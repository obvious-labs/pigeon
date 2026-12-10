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
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncGmailEverywhere, syncGmailWorkspace, toInboundEvent } from './service';
import { runPastMailBackfill } from './backfill';
import { savePastMailChoice } from '@/core/setup/service';
import type { GmailSyncAdapter } from './gmail-sync-adapter';

import { eq } from 'drizzle-orm';

import { encryptCredential } from '@/core/connectors/crypto';
import { intakeEmail } from '@/core/conversations/email-intake';
import { DEV_ONLY_CREDENTIAL_KEY } from '@/env';
import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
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
 * mail, listSince answers from a cursor, listWindow answers the backfill's
 * `newer_than` query from the mails' received dates, fetchFull answers the
 * mail. The fault switches mirror the emulated double's (failWith / reset)
 * so a checker's failure scenarios read the same.
 */
function fakeMailbox(initialHistoryId = '100') {
  // The clock the window filter reads: the tests' fixed now.
  const now = Date.parse('2026-12-09T12:00:00.000Z');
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
    async listWindow(days) {
      log.push(`window:${days}`);
      const cutoff = now - days * 86_400_000;
      return [...mails.entries()]
        .filter(([, entry]) => Date.parse(entry.email.receivedAt) >= cutoff)
        .map(([id]) => id);
    },
    async fetchFull(id) {
      log.push(`fetch:${id}`);
      return mails.get(id)?.email ?? null;
    },
  };
  return {
    adapter,
    log,
    deliver(id: string, threadId: string, body: string, receivedAt?: string) {
      historyId += 1;
      const email = delivered(id, threadId, body);
      if (receivedAt) email.receivedAt = receivedAt;
      mails.set(id, { email, historyId });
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
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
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
      accessToken: encryptCredential(
        'stored-token',
        { organizationId: orgId, kind: 'gmail', column: 'access_token' },
        [DEV_ONLY_CREDENTIAL_KEY],
      ),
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
      accessToken: encryptCredential(
        'stored-token-2',
        { organizationId: otherOrgId, kind: 'gmail', column: 'access_token' },
        [DEV_ONLY_CREDENTIAL_KEY],
      ),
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

  describe('the past-mail backfill (P2, C2)', () => {
    it('backfills the chosen window into conversations and answers nothing (C2)', async () => {
      const mailbox = fakeMailbox('700');
      // In the 7-day window, and 19 days old (outside it).
      mailbox.deliver(
        'g-in-window',
        'g-thread-in',
        'Filed from the past.',
        '2026-12-03T12:00:00.000Z',
      );
      mailbox.deliver(
        'g-too-old',
        'g-thread-old',
        'Older than the window.',
        '2026-11-20T12:00:00.000Z',
      );

      const result = await runPastMailBackfill(db, orgId, 'last_7_days', {
        adapter: mailbox.adapter,
      });

      expect(result).toEqual({ ran: true, imported: 1, skipped: 0, completed: true });
      expect(mailbox.log).toContain('window:7');
      // The window query asked for the chosen days, nothing wider.
      expect(mailbox.log).not.toContain('window:30');
      const stored = await db.select().from(message);
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        channel: 'gmail',
        direction: 'incoming',
        externalMessageId: 'g-in-window',
      });
      const conversations = await db.select().from(conversation);
      expect(conversations).toHaveLength(1);
      // Ami answered none of it: backfilled mail is history, not arrivals.
      const replies = await db.select().from(message).where(eq(message.direction, 'outgoing'));
      expect(replies).toHaveLength(0);
      // The cursor initialized BEFORE the import — the split marker between
      // the backfill's past and the sync's future.
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailHistoryId).toBe('702');
    });

    it('last_30_days takes the wider window (C2)', async () => {
      const mailbox = fakeMailbox('700');
      mailbox.deliver(
        'g-in-window',
        'g-thread-in',
        'Filed from the past.',
        '2026-12-03T12:00:00.000Z',
      );
      mailbox.deliver(
        'g-nineteen-days',
        'g-thread-19',
        'Nineteen days old.',
        '2026-11-20T12:00:00.000Z',
      );

      const result = await runPastMailBackfill(db, orgId, 'last_30_days', {
        adapter: mailbox.adapter,
      });

      expect(result).toEqual({ ran: true, imported: 2, skipped: 0, completed: true });
      expect(mailbox.log).toContain('window:30');
      expect((await db.select().from(message)).length).toBe(2);
    });

    it('from_now_on imports nothing and owns no cursor (C2)', async () => {
      const mailbox = fakeMailbox('700');
      mailbox.deliver(
        'g-in-window',
        'g-thread-in',
        'Within any window.',
        '2026-12-03T12:00:00.000Z',
      );

      const result = await runPastMailBackfill(db, orgId, 'from_now_on', {
        adapter: mailbox.adapter,
      });

      expect(result).toEqual({ ran: false, imported: 0, skipped: 0, completed: true });
      expect((await db.select().from(message)).length).toBe(0);
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailHistoryId).toBeNull();
      expect(mailbox.log).toEqual([]); // Gmail was never called.

      // The continuous sync then initializes the cursor and reads FORWARD
      // only — nothing historical is imported by "from now on" (C2).
      const cycle = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
      expect(cycle).toMatchObject({ stored: 0, initialized: true });
      expect((await db.select().from(message)).length).toBe(0);
    });

    it('a re-run of the same window imports nothing twice (C2, C3)', async () => {
      const mailbox = fakeMailbox('700');
      mailbox.deliver('g-one', 'g-thread-one', 'First past mail.', '2026-12-03T12:00:00.000Z');
      mailbox.deliver('g-two', 'g-thread-two', 'Second past mail.', '2026-12-05T12:00:00.000Z');

      const first = await runPastMailBackfill(db, orgId, 'last_7_days', {
        adapter: mailbox.adapter,
      });
      expect(first).toEqual({ ran: true, imported: 2, skipped: 0, completed: true });

      // The re-callable action's second save (or a crashed first run's
      // retry) re-lists the window; every id is already stored, so the
      // intake dedup files them as replays (C3's backstop).
      const second = await runPastMailBackfill(db, orgId, 'last_7_days', {
        adapter: mailbox.adapter,
      });
      expect(second).toEqual({ ran: true, imported: 0, skipped: 2, completed: true });
      expect((await db.select().from(message)).length).toBe(2);
      expect((await db.select().from(conversation)).length).toBe(2);
    });

    it('backfill and continuous sync overlap without gaps or doubles (C2, C3)', async () => {
      const mailbox = fakeMailbox('700');
      mailbox.deliver(
        'g-past-1',
        'g-thread-1',
        'Filed by the backfill.',
        '2026-12-03T12:00:00.000Z',
      );

      const backfill = await runPastMailBackfill(db, orgId, 'last_7_days', {
        adapter: mailbox.adapter,
      });
      expect(backfill).toEqual({ ran: true, imported: 1, skipped: 0, completed: true });
      // The cursor initialized to the mailbox's current history id before
      // the import, so mail arriving DURING the backfill is the sync's.
      mailbox.deliver(
        'g-during-backfill',
        'g-thread-2',
        'Arrived mid-backfill.',
        '2026-12-09T11:59:00.000Z',
      );

      const cycle = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
      expect(cycle).toMatchObject({ listed: 1, stored: 1 });

      // The overlap itself: a backfill re-run now lists the mid-backfill
      // mail too — both window mails are already stored, so both file as
      // replays, not second rows.
      const rerun = await runPastMailBackfill(db, orgId, 'last_7_days', {
        adapter: mailbox.adapter,
      });
      expect(rerun).toEqual({ ran: true, imported: 0, skipped: 2, completed: true });
      expect((await db.select().from(message)).length).toBe(2);

      // And the two paths RACING on one id end as one row: the sync replays
      // from its cursor while the backfill re-lists the same window.
      mailbox.deliver(
        'g-race',
        'g-thread-3',
        'Delivered to both paths.',
        '2026-12-09T12:00:00.000Z',
      );
      await Promise.all([
        runPastMailBackfill(db, orgId, 'last_7_days', { adapter: mailbox.adapter }),
        syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }),
      ]);
      const stored = await db.select().from(message);
      expect(stored).toHaveLength(3);
      const ids = stored.map((row) => row.externalMessageId).sort();
      expect(ids).toEqual(['g-during-backfill', 'g-past-1', 'g-race']);
    });

    it('leaves an existing cursor standing — the sync owns where it stands', async () => {
      const mailbox = fakeMailbox('700');
      await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter }); // cursor init to '700'
      mailbox.deliver(
        'g-in-window',
        'g-thread-in',
        'Filed from the past.',
        '2026-12-03T12:00:00.000Z',
      );

      await runPastMailBackfill(db, orgId, 'last_7_days', { adapter: mailbox.adapter });

      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailHistoryId).toBe('700');
      // The sync's next cycle replays the window mail from its own cursor
      // and dedups it against the backfill's import.
      const cycle = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter });
      expect(cycle).toMatchObject({ listed: 1, stored: 0, skipped: 1 });
      expect((await db.select().from(message)).length).toBe(1);
    });

    it('the trigger runs once on first save, skips an unchanged re-save, and re-runs on a changed choice', async () => {
      const mailbox = fakeMailbox('700');
      const backfill = vi
        .fn<typeof runPastMailBackfill>()
        .mockResolvedValue({ ran: true, imported: 0, skipped: 0, completed: true });

      await savePastMailChoice(db, {
        organizationId: orgId,
        choice: 'last_7_days',
        mode: 'production',
        backfill,
      });
      expect(backfill).toHaveBeenCalledTimes(1);
      expect(backfill).toHaveBeenCalledWith(db, orgId, 'last_7_days', { mode: 'production' });
      // A run that happened stamps the marker: the sync cycle's rerun must
      // not treat this workspace as consumed-without-backfill later.
      const stamped = await db
        .select()
        .from(connector)
        .where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(stamped[0]?.gmailBackfillRanAt).not.toBeNull();

      // Unchanged re-save: already imported, nothing re-runs.
      await savePastMailChoice(db, {
        organizationId: orgId,
        choice: 'last_7_days',
        mode: 'production',
        backfill,
      });
      expect(backfill).toHaveBeenCalledTimes(1);

      // A changed choice re-runs for the new window.
      await savePastMailChoice(db, {
        organizationId: orgId,
        choice: 'last_30_days',
        mode: 'production',
        backfill,
      });
      expect(backfill).toHaveBeenCalledTimes(2);

      // From now on never backfills, and the choice still persists.
      await savePastMailChoice(db, {
        organizationId: orgId,
        choice: 'from_now_on',
        mode: 'production',
        backfill,
      });
      expect(backfill).toHaveBeenCalledTimes(2);

      const rows = await db.select().from(organization).where(eq(organization.id, orgId));
      expect(rows[0]?.setupPastMailChoices).toBe('from_now_on');
      expect(rows[0]?.setupStep).toBe(2);
      expect(mailbox.log).toEqual([]); // the spy stood in; no adapter calls
    });
  });

  describe('the C2 rerun: a choice consumed before the backfill deployed (todo_1KGxAgII)', () => {
    /** The consumed-without-backfill workspace: setup finished, choice stored, no marker. */
    async function seedConsumedWorkspace(choice: string, now: Date): Promise<void> {
      await db
        .update(organization)
        .set({ setupPastMailChoices: choice, setupFinishedAt: now })
        .where(eq(organization.id, orgId));
    }

    it('a choice consumed with no marker gets its window imported exactly once on the next sync cycle (1)', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      const mailbox = fakeMailbox('100');
      mailbox.deliver(
        'g-missed-1',
        'g-thread-1',
        'Missed: saved before the backfill deployed.',
        '2026-12-03T12:00:00.000Z',
      );
      mailbox.deliver(
        'g-missed-2',
        'g-thread-2',
        'Missed too: saved before the backfill deployed.',
        '2026-12-05T12:00:00.000Z',
      );

      // The first post-deploy cycle: the rerun imports the window, then the
      // cycle itself reads forward from the cursor.
      const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });

      expect(result).toMatchObject({ listed: 0, stored: 0 });
      const stored = await db.select().from(message);
      expect(stored).toHaveLength(2);
      expect(stored.map((row) => row.externalMessageId).sort()).toEqual([
        'g-missed-1',
        'g-missed-2',
      ]);
      // Ami answered none of the backfilled history (P2's rule).
      const replies = await db.select().from(message).where(eq(message.direction, 'outgoing'));
      expect(replies).toHaveLength(0);
      // The marker is set: no later cycle re-runs anything.
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailBackfillRanAt).not.toBeNull();
      // The rerun for a finished workspace happens in EVERY cycle until the
      // marker lands, and its backfill initializes the cursor to the
      // mailbox's current id before importing (P2's contract) — '102' after
      // the two delivers, the split marker between past and future.
      expect(rows[0]?.gmailHistoryId).toBe('102');

      // The next cycle imports nothing again: exactly once.
      const second = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });
      expect(second).toMatchObject({ listed: 0, stored: 0 });
      expect((await db.select().from(message)).length).toBe(2);
      // The window was listed once, by the rerun.
      expect(mailbox.log.filter((entry) => entry === 'window:7')).toHaveLength(1);
    });

    it('a concurrent second poll cycle does not duplicate the import (2)', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      const mailbox = fakeMailbox('100');
      mailbox.deliver(
        'g-rerun-1',
        'g-thread-1',
        'Two cycles race for this window.',
        '2026-12-03T12:00:00.000Z',
      );

      // Two cycles start together, as two overlapping per-minute sweeps do
      // on a redeploy: the claim (row lock on the marker) arbitrates, and
      // the intake-identity dedup is the second backstop. Which call wins
      // the claim is scheduling luck; the cycles' own `stored` counts stay
      // 0 either way — the rerun's import does not flow through them — so
      // the proof is the database: exactly one row for the raced window.
      await Promise.all([
        syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now }),
        syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now }),
      ]);
      const stored = await db.select().from(message);
      expect(stored).toHaveLength(1);
      expect(stored[0]?.externalMessageId).toBe('g-rerun-1');
      const conversations = await db.select().from(conversation);
      expect(conversations).toHaveLength(1);
      // The claim stamped the marker exactly once (a timestamp, not a
      // double-write artifact).
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailBackfillRanAt).not.toBeNull();
    });

    it('an already-marked workspace is untouched — the rerun never looks (3)', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      await db
        .update(connector)
        .set({ gmailBackfillRanAt: new Date('2026-12-09T00:00:00.000Z') })
        .where(eq(connector.id, 'cnx-gmail-birdseed'));
      const mailbox = fakeMailbox('100');
      mailbox.deliver(
        'g-window-1',
        'g-thread-1',
        'Sits in the window, never imported by the rerun.',
        '2026-12-03T12:00:00.000Z',
      );

      const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });

      expect(result).toMatchObject({ listed: 0, stored: 0, initialized: true });
      expect((await db.select().from(message)).length).toBe(0);
      // Gmail was called for the cursor init only — no window list, no fetch.
      expect(mailbox.log).toEqual([]);
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailBackfillRanAt).toEqual(new Date('2026-12-09T00:00:00.000Z'));
    });

    it("an unfinished setup with a null marker stays the save handler's job — the sync cycle never reruns it", async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      // Choice saved (step 1's write) but setup still open, no marker.
      await db
        .update(organization)
        .set({ setupPastMailChoices: 'last_7_days', setupFinishedAt: null })
        .where(eq(organization.id, orgId));
      const mailbox = fakeMailbox('100');
      mailbox.deliver(
        'g-setup-open',
        'g-thread-1',
        'Window mail while setup is open.',
        '2026-12-03T12:00:00.000Z',
      );

      const result = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });
      expect(result).toMatchObject({ listed: 0, stored: 0, initialized: true });
      expect((await db.select().from(message)).length).toBe(0);
      expect(mailbox.log).toEqual([]);
    });

    it('a failed rerun releases its claim and the next cycle retries the window (D4)', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      const mailbox = fakeMailbox('100');
      mailbox.deliver(
        'g-crash-1',
        'g-thread-1',
        'The window import died mid-fetch.',
        '2026-12-03T12:00:00.000Z',
      );
      // One message fails its full read (the fetch throws): the rerun's
      // batch rejects, the cycle's error propagates (D4).
      const originalFetch = mailbox.adapter.fetchFull;
      mailbox.adapter.fetchFull = async (id: string) => {
        if (id === 'g-crash-1') throw new Error('gmail full read failed');
        return originalFetch(id);
      };
      await expect(
        syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now }),
      ).rejects.toThrow('gmail full read failed');
      // The failed rerun released its claim — the next cycle may retry.
      const released = await db
        .select()
        .from(connector)
        .where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(released[0]?.gmailBackfillRanAt).toBeNull();
      expect((await db.select().from(message)).length).toBe(0);

      // Recovery: the fault clears (Gmail heals), the next cycle claims
      // again and the window lands once.
      mailbox.adapter.fetchFull = originalFetch;
      const recovered = await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });
      expect(recovered).toMatchObject({ listed: 0, stored: 0 });
      const stored = await db.select().from(message);
      expect(stored).toHaveLength(1);
      expect(stored[0]?.externalMessageId).toBe('g-crash-1');
      const marked = await db
        .select()
        .from(connector)
        .where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(marked[0]?.gmailBackfillRanAt).not.toBeNull();
    });

    it('a pass the budget stops releases the claim; the next cycle completes the remaining window and stamps once (the 2026-12-09 incident)', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      const mailbox = fakeMailbox('100');
      // The incident's shape: a window the deployed rerun only got its
      // newest prefix through before its function was hard-killed —
      // 39 ids, 9 stored, the marker left set, the rest silently lost.
      mailbox.deliver('g-inc-1', 'g-t1', 'Newest window mail.', '2026-12-08T12:00:00.000Z');
      mailbox.deliver('g-inc-2', 'g-t2', 'Middle window mail.', '2026-12-05T12:00:00.000Z');
      mailbox.deliver('g-inc-3', 'g-t3', 'Oldest window mail.', '2026-12-03T12:00:00.000Z');

      // Cycle 1: the per-run budget stops the pass after one message.
      // The claim is RELEASED — a partially imported window never keeps
      // its marker, so the next cycle can re-claim and continue.
      await syncGmailWorkspace(db, orgId, {
        adapter: mailbox.adapter,
        now,
        maxMessages: 1,
      });
      const mid = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(mid[0]?.gmailBackfillRanAt).toBeNull();
      const partial = await db.select().from(message);
      expect(partial.map((row) => row.externalMessageId)).toEqual(['g-inc-1']);

      // Cycle 2: re-claims, finishes the remaining window, stamps once.
      await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });
      const stored = await db.select().from(message);
      expect(stored.map((row) => row.externalMessageId).sort()).toEqual([
        'g-inc-1',
        'g-inc-2',
        'g-inc-3',
      ]);
      const done = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      // A completion stamp, never the in-flight sentinel.
      expect(done[0]?.gmailBackfillRanAt?.getTime()).toBeGreaterThan(0);

      // Cycle 3: the stamp is terminal — the window is not listed again.
      await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });
      expect(mailbox.log.filter((entry) => entry === 'window:7')).toHaveLength(2);
      expect((await db.select().from(message)).length).toBe(3);
    });

    it('a hard kill between claim and stamp leaves a re-claimable sentinel — the next cycle recovers', async () => {
      const now = new Date('2026-12-09T12:00:00.000Z');
      await seedConsumedWorkspace('last_7_days', now);
      const mailbox = fakeMailbox('100');
      mailbox.deliver('g-kill-1', 'g-t1', 'Died mid-window.', '2026-12-05T12:00:00.000Z');
      mailbox.deliver('g-kill-2', 'g-t2', 'Never fetched that cycle.', '2026-12-03T12:00:00.000Z');
      // The hard kill's wake: the claim committed (the in-flight sentinel)
      // and the process died before any cleanup could run — the catch that
      // releases the claim never fired. (The pre-fix code left a real
      // claim timestamp here, which stranded the marker permanently; that
      // state is healed by migration 0023, see rearm-backfill-claims.)
      await db
        .update(connector)
        .set({ gmailBackfillRanAt: new Date(0) })
        .where(eq(connector.id, 'cnx-gmail-birdseed'));

      await syncGmailWorkspace(db, orgId, { adapter: mailbox.adapter, now });

      // The next cycle re-claimed over the dead sentinel and finished the
      // window, stamping the real completion time.
      const stored = await db.select().from(message);
      expect(stored.map((row) => row.externalMessageId).sort()).toEqual(['g-kill-1', 'g-kill-2']);
      const done = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(done[0]?.gmailBackfillRanAt?.getTime()).toBeGreaterThan(0);
    });

    it('a save-path pass the budget stops releases the marker instead of stamping it', async () => {
      const mailbox = fakeMailbox('700');
      mailbox.deliver('g-save-1', 'g-t1', 'First window mail.', '2026-12-03T12:00:00.000Z');
      const backfill = vi
        .fn<typeof runPastMailBackfill>()
        .mockResolvedValue({ ran: true, imported: 0, skipped: 0, completed: false });

      await savePastMailChoice(db, {
        organizationId: orgId,
        choice: 'last_7_days',
        mode: 'production',
        backfill,
      });

      expect(backfill).toHaveBeenCalledTimes(1);
      // An incomplete pass never stamps — the sync cycle's rerun finishes
      // the window once setup is finished.
      const rows = await db.select().from(connector).where(eq(connector.id, 'cnx-gmail-birdseed'));
      expect(rows[0]?.gmailBackfillRanAt).toBeNull();
      // The choice itself still persisted: the user's click is not lost.
      const orgs = await db.select().from(organization).where(eq(organization.id, orgId));
      expect(orgs[0]?.setupPastMailChoices).toBe('last_7_days');
      expect(orgs[0]?.setupStep).toBe(2);
    });
  });
});
