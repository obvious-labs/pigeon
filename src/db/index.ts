import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { getEnv } from '@/env';
import * as schema from '@/db/schema';

/** The database handle passed into core queries. Created lazily on first use; never at import. */
export type PigeonDb = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Pool bounds, in seconds (postgres.js units), for a serverless deployment on
 * Neon — the Dec 10 stream-truncation fix. With the driver defaults the pool
 * is unbounded in every direction that matters: `idle_timeout: null` keeps a
 * warm lambda's connections open forever, and `query_timeout: 0` gives a
 * query no deadline. When Neon (or the network path) drops an established
 * connection silently — scale-to-zero, NAT eviction — the socket sits
 * half-open: no reply, no FIN, and the pending query never settles. A render
 * that lands that connection then streams the shell (status 200 committed)
 * and hangs forever: the Suspense boundary's payload and completion script
 * never arrive, the browser stays on Loading, and nothing logs anywhere.
 * These bounds make a poisoned read fail loudly instead — the query rejects
 * within its deadline, the error surfaces through the render, and idle or
 * over-the-hill connections are recycled before they can go stale.
 */
export const poolSeconds = {
  /** A connection attempt dies in seconds, not the 30-second driver default. */
  connect_timeout: 10,
  /** An idle pooled connection closes after a minute — before it can silently rot. */
  idle_timeout: 60,
  /** Recycle connections proactively (the driver default is a random 30–60 min). */
  max_lifetime: 60 * 30,
  /** TCP keepalive probes every 30s keep NAT state alive and surface dead peers. */
  keep_alive: 30,
  /**
   * A query that has not finished in 30s is cancelled and rejects — worst
   * case ~35s, when the cancel itself goes unanswered (cancel_timeout). The
   * request-path queries are all small (counts, single-row lookups, batched
   * intake statements); the one legitimately long caller, the deploy
   * migrator, builds its own client in `src/db/migrate.ts` and is untouched.
   */
  query_timeout: 30,
  /** A waiter for a stuck pool slot errors instead of queueing forever. */
  queue_timeout: 30,
} as const;

let handle: PigeonDb | undefined;

export function getDb(): PigeonDb {
  handle ??= drizzle(postgres(getEnv().databaseUrl, { ...poolSeconds }), { schema });
  return handle;
}
