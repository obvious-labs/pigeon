/**
 * The Dec 10 stream-truncation regression test (db/pool bounds).
 *
 * Not a seeded PGlite test: the bug lives in the postgres.js pool/wire layer,
 * below any SQL, so the double here is a scripted TCP server speaking just
 * enough of the Postgres wire protocol to complete a handshake and then go
 * silent — the half-open state a warm Vercel lambda holds when Neon (or the
 * network path) drops an established connection without a FIN. On the old
 * code a query against such a socket never settles; the pool bounds in
 * `poolSeconds` must make it reject instead.
 */
import { afterAll, describe, expect, it } from 'vitest';
import net from 'node:net';

import postgres from 'postgres';

import { poolSeconds } from './index';

/** AuthenticationOk ('R', len 8, code 0) then ReadyForQuery ('Z', len 5, idle). */
const HANDSHAKE = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]);

/** A server that completes the startup handshake and then never replies. */
function silentServer(): Promise<net.Server> {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      let handshaken = false;
      socket.on('data', () => {
        if (handshaken) return; // Queries, cancel requests: silence.
        handshaken = true;
        // Write, never end: the socket stays open and silent — the half-open
        // state, not a clean close (which the client reports as an error).
        socket.write(HANDSHAKE);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function listenPort(): Promise<number> {
  const server = await silentServer();
  const { port } = server.address() as net.AddressInfo;
  afterEachServers.push(server);
  return port;
}

const afterEachServers: net.Server[] = [];

afterAll(() => {
  for (const server of afterEachServers) server.close();
});

describe('pool bounds (the stream-truncation fix)', () => {
  it('sets every pool knob the driver understands', async () => {
    // Built against a real driver instance (never connected) so a mistyped
    // option name — which postgres.js would silently drop — fails here.
    const sql = postgres('postgres://test:test@127.0.0.1:1/test', { ...poolSeconds });
    for (const [option, value] of Object.entries(poolSeconds)) {
      expect(sql.options[option as keyof typeof sql.options]).toBe(value);
    }
    await sql.end({ timeout: 1 });
  });

  it('rejects a query on a silently-dead connection within its timeout', async () => {
    const port = await listenPort();
    const sql = postgres(`postgres://test:test@127.0.0.1:${port}/test`, {
      ...poolSeconds,
      query_timeout: 1, // The bound under test, sped up for the clock.
      cancel_timeout: 1, // The cancel's own grace, sped up with it.
      fetch_types: false, // Keep the scripted query the only in-flight one.
      connect_timeout: 5,
    });
    const started = Date.now();
    await expect(sql`select 1`).rejects.toThrow(/query_timeout|did not finish/i);
    expect(Date.now() - started).toBeLessThan(4000);
    await sql.end({ timeout: 1 });
  });

  it('documents the old behavior: without a deadline the query never settles', async () => {
    const port = await listenPort();
    const sql = postgres(`postgres://test:test@127.0.0.1:${port}/test`, {
      fetch_types: false,
      connect_timeout: 5,
    });
    let settled = false;
    const query = sql`select 1`.then(
      () => (settled = true),
      () => (settled = true),
    );
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(settled).toBe(false); // The half-open hang, exactly as production saw.
    await sql.end({ timeout: 1 });
    await query;
  });
});
