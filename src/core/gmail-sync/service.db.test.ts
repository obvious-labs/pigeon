/**
 * The Gmail history sync against a real (PGlite) database: the cursor
 * initializes on the first cycle and persists across "restarts" (C4), a
 * cycle that dies mid-window re-reads the same window and dedupes on the
 * intake-identity index — no gaps, no doubles (C3, C4), racing inserts of
 * one message id end as one row (C3), and a workspace without a connected
 * gmail connector is never synced (C5). The adapter is an in-memory double
 * standing in for the Gmail REST reads; the fault switches ride it the way
 * the emulated double's do for the checker.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { eq } from 'drizzle-orm';

import { syncGmailEverywhere, syncGmailWorkspace, toInboundEvent } from './service';
import type { GmailSyncAdapter } from './gmail-sync-adapter';
import { intakeEmail } from '@/core/conversations/email-intake';
import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { connector, conversation, message, organization, pigeonhole } from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

/** One delivered mail, as the sync's full read would return it. */
function delivered(id: string, threadId: string, body: string) {
  return {
    id,
    threadId,
    from: 'Nell Abara <nell@fieldnote.example>',
    to: 'support@birdseed.example',
    subject: 'Synced mail',
    body,
    receivedAt: '2026-12-09T12:00:00.000Z',
  };
}

/**
 * An in-memory Gmail mailbox: history entries accumulate as tests deliver
 * mail, listSince answers from a cursor, fetchFull answers the mail. The
 * fault switches mirror the emulated double's (failWith / reset) so a
 * checker's failure scenarios read the same.
 */
function fakeMailbox(initialHistoryId = '100') {
  const mails = new Map<string, { email: ReturnType<typeof delivered>; historyId: number }>();
  let historyId = Number(initialHistoryId);
  const log: string[] = [];
  const adapter: GmailSyncAdapter = {
    async currentHistoryId() {
      return String(historyId);
    },
    async listSince(startHistoryId) {
      log.push(`list:${startHistoryId}`);
      const cursor = Number(startHistoryId);
      const messageIds = [...mails.entries()]
        .filter(([, entry]) => entry.historyId > cursor)
        .map(([id]) => id);
      return { messageIds, nextHistoryId: String(historyId) };
    },
    async fetchFull(id) {
      log.push(`fetch:${id}`);
      return mails.get(id)?.email ?? null;
    },
  };
  return {
    adapter,
    log,
    deliver(id: string, threadId: string, body: string) {
      historyId += 1;
      mails.set(id, { email: delivered(id, threadId, body), historyId });
      return String(historyId);
    },
    failListWith(error: Error) {
      // One-shot, like the emulated double's failWith → reset cycle: the
      // next list succeeds, so the test can prove the recovery.
      adapter.listSince = async (_startHistoryId) => {
        adapter.listSince = async (start) => {
          log.push(`list:${start}`);
          const cursor = Number(start);
          const messageIds = [...mails.entries()]
            .filter(([, entry]) => entry.historyId > cursor)
            .map(([id]) => id);
          return { messageIds, nextHistoryId: String(historyId) };
        };
        throw error;
      };
    },
  };
}

describe('gmail history sync (PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let orgId: string;

  beforeEach(async () => {
    db = (await testDb()).db;

    const orgRows = await db
      .insert(organization)
      .values(buildOrganization({ supportAddress: 'support@birdseed.example' }))
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    await db.insert(pigeonhole).values(buildPigeonhole({ organizationId: orgId, sortOrder: 0 }));

    await db.insert(connector).values({
      id: 'cnx-gmail-birdseed',
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'support@birdseed.example',
      accessToken: 'stored-token',
    });
  });

  it('initializes the cursor on the first cycle without importing anything', async () => {
    const mailbox = fakeMailbox('700');
    mailbox.deliver('m-old', 't-old', 'Delivered before the cursor existed.');

    const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });

    expect(result).toEqual({ listed: 0, stored: 0, skipped: 0, initialized: true });
    const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
    expect(rows[0]?.gmailHistoryId).toBe('701');
    // The pre-cursor mail is not this cycle's to file — P2's backfill owns it.
    const stored = await db.select().from(message);
    expect(stored).toHaveLength(0);
  });

  it('stores new mail through intakeEmail with the Gmail message id as identity (C1, C3)', async () => {
    const mailbox = fakeMailbox('100');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // init
    mailbox.deliver('g-msg-1', 'g-thread-1', 'First synced body.');

    const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });

    expect(result).toMatchObject({ listed: 1, stored: 1, skipped: 0, initialized: false });
    const stored = await db.select().from(message);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      channel: 'gmail',
      direction: 'incoming',
      externalMessageId: 'g-msg-1',
      externalThreadId: 'g-thread-1',
      body: 'First synced body.',
    });
    const conversations = await db.select().from(conversation);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]?.subject).toBe('Synced mail');
  });

  it('advances the cursor and never re-stores on the next cycle (C4)', async () => {
    const mailbox = fakeMailbox('100');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // init
    mailbox.deliver('g-msg-1', 'g-thread-1', 'Body one.');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });

    // A fresh cycle (a restarted process, a redeploy) reads the same
    // cursor from the connector row and finds nothing new.
    const second = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
    expect(second).toMatchObject({ listed: 0, stored: 0 });
    expect((await db.select().from(message)).length).toBe(1);
  });

  it('resumes a missed cycle from the unchanged cursor with no gaps or doubles (C4)', async () => {
    const mailbox = fakeMailbox('100');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // init
    mailbox.deliver('g-msg-1', 'g-thread-1', 'Arrives during the outage.');
    mailbox.failListWith(new Error('gmail is down'));

    // The failing cycle (D4): the error propagates, the cursor stays put.
    await expect(syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter })).rejects.toThrow(
      'gmail is down',
    );
    const mid = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
    expect(mid[0]?.gmailHistoryId).toBe('100'); // the init value, unchanged

    // Recovery: the same window is re-read and the mail lands once.
    const recovered = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
    expect(recovered).toMatchObject({ listed: 1, stored: 1 });
    const stored = await db.select().from(message);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.externalMessageId).toBe('g-msg-1');
  });

  it('dedupes two racing deliveries of one message id into one row (C3)', async () => {
    const event = toInboundEvent(delivered('g-race-1', 'g-thread-race', 'Delivered twice.'));
    // Both deliveries start before either commits — the intake-identity
    // unique index arbitrates, the loser answers the winner's row.
    const [first, second] = await Promise.all([
      intakeEmail(db, { ...event }),
      intakeEmail(db, { ...event }),
    ]);
    expect(first.ok && second.ok).toBe(true);
    expect(first.ok ? first.conversationId : '').toBe(second.ok ? second.conversationId : '');
    const stored = await db.select().from(message);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.externalMessageId).toBe('g-race-1');
  });

  it('treats a sync delivery of an already-webhook-stored message as a replay (C3)', async () => {
    // The webhook path stored it first.
    await intakeEmail(db, {
      from: 'Nell Abara <nell@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Synced mail',
      body: 'Delivered by webhook, then seen by sync.',
      messageId: 'g-both-1',
      threadId: 'g-thread-both',
      receivedAt: '2026-12-09T12:00:00.000Z',
    });
    const mailbox = fakeMailbox('100');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // init
    mailbox.deliver('g-both-1', 'g-thread-both', 'Delivered by webhook, then seen by sync.');

    const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
    expect(result).toMatchObject({ listed: 1, stored: 0, skipped: 1 });
    expect((await db.select().from(message)).length).toBe(1);
  });

  it('skips a message with no sender (a draft) and still advances the cursor', async () => {
    const mailbox = fakeMailbox('100');
    await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // init
    // Deliver a real mail, then make its full read answer null (a draft's
    // shape): the cycle skips it honestly and moves the cursor past it.
    mailbox.deliver('g-draft-1', 'g-thread-draft', 'Never stored.');
    mailbox.adapter.fetchFull = async () => null;

    const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
    expect(result).toMatchObject({ listed: 1, stored: 0, skipped: 1 });
    expect((await db.select().from(message)).length).toBe(0);
    const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
    expect(rows[0]?.gmailHistoryId).toBe('101');
  });

  it('never syncs a workspace without a connected gmail connector (C5)', async () => {
    await db
      .update(connector)
      .set({ state: 'not_connected' })
      .where(eq(connector.id, 'cnx-gmail-birdseed'));
    const mailbox = fakeMailbox('100');

    const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });

    expect(result).toEqual({ listed: 0, stored: 0, skipped: 0, initialized: false });
    expect(mailbox.log).toEqual([]); // Gmail was never called
    const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
    expect(rows[0]?.gmailHistoryId).toBeNull();
  });

  it('refuses webhook intake for a connectorless workspace with connector_not_connected (C5)', async () => {
    // A second workspace with no gmail connector at all.
    const otherRows = await db
      .insert(organization)
      .values(buildOrganization({ supportAddress: 'help@northwind.example' }))
      .returning();
    const otherOrgId = must(otherRows[0], 'second organization').id;
    await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: otherOrgId, sortOrder: 0 }));

    const result = await intakeEmail(db, {
      from: 'Nell <nell@fieldnote.example>',
      to: 'help@northwind.example',
      subject: 'No connector here',
      body: 'This workspace never connected Gmail.',
      messageId: 'g-nc-1',
      receivedAt: '2026-12-09T12:00:00.000Z',
    });
    expect(result).toEqual({ ok: false, reason: 'connector_not_connected' });
  });

  it('the sweep covers every connected workspace and isolates one failure (D4)', async () => {
    // A second connected workspace.
    const otherRows = await db
      .insert(organization)
      .values(buildOrganization({ supportAddress: 'help@northwind.example' }))
      .returning();
    const otherOrgId = must(otherRows[0], 'second organization').id;
    await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: otherOrgId, sortOrder: 0 }));
    await db.insert(connector).values({
      id: 'cnx-gmail-northwind',
      organizationId: otherOrgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'help@northwind.example',
      accessToken: 'stored-token-2',
    });

    const failing = fakeMailbox('100');
    const healthy = fakeMailbox('100');
    // Both workspaces initialize before the sweep, so the sweep cycle is
    // a resume — the shape production is always in after the first minute.
    await syncGmailWorkspace(db, orgId, { adapter: failing.adapter });
    await syncGmailWorkspace(db, otherOrgId, { adapter: healthy.adapter });
    failing.failListWith(new Error("this workspace's mailbox is unreachable"));
    healthy.deliver('g-sweep-1', 'g-thread-sweep', 'Swept in.');

    // One workspace failing must not stop the other (D4): the sweep logs
    // the failure, stores the healthy workspace's mail, and reports both.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = await syncGmailEverywhere(db, {
        buildAdapter: (organizationId) =>
          organizationId === orgId ? failing.adapter : healthy.adapter,
      });
      expect(result).toEqual({ workspaces: 2, stored: 1, failed: 1 });
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('failed; retries next cycle.'),
        expect.any(Error),
      );
    } finally {
      consoleError.mockRestore();
    }
    // The failed workspace's cursor is unchanged; the healthy one advanced.
    const failedRows = await db
      .select()
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail-birdseed'));
    expect(failedRows[0]?.gmailHistoryId).toBe('100');
    const healthyRows = await db
      .select()
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail-northwind'));
    expect(healthyRows[0]?.gmailHistoryId).toBe('101');
  });
});
