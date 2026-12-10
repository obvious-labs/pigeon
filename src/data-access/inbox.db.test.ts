import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  approveDraft,
  countQueue,
  createAmiDraft,
  getActiveDraft,
  listActivity,
  listMessages,
  listPigeonholesWithCounts,
  listQueue,
  markConversationDone,
  moveConversation,
  recordActivity,
  reopenConversation,
  snoozeConversation,
  unsnoozeConversation,
  setDraftAside,
  editDraft,
  retryDraftForSend,
  markDraftSendAlone,
  getLatestDraft,
  listFactsForDraft,
  undoDraftSend,
  assignConversation,
} from './inbox';
import { countQueueRows, findConversationRows } from './queue';
import {
  buildActivityLogEntry,
  buildConversation,
  buildCustomer,
  buildMember,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  amiDraft,
  conversation,
  customer,
  handoff,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import { getWorkspaceIdForUser } from './workspace';
import { eq } from 'drizzle-orm';

/** Unwrap an indexed insert result; TS strictness made explicit by choice. */
function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

describe('inbox data access (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let otherHoleId: string;
  let userId: string;
  let otherUserId: string;
  let otherCustomerId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values([buildUser(), buildUser()]).returning();
    userId = must(users[0], 'user').id;
    otherUserId = must(users[1], 'user').id;
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: must(orgs[0], 'organization').id, sortOrder: 0 }),
        buildPigeonhole({ organizationId: must(orgs[1], 'organization').id, sortOrder: 0 }),
      ])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    holeId = must(holes[0], 'pigeonhole').id;
    otherHoleId = must(holes[1], 'pigeonhole').id;
    const otherCustomers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: otherOrgId }))
      .returning();
    otherCustomerId = must(otherCustomers[0], 'customer').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedConversation(overrides: Parameters<typeof buildConversation>[0] = {}) {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId: (await seedCustomer()).id,
          ...overrides,
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  async function seedCustomer() {
    const rows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    return must(rows[0], 'customer');
  }

  describe('queue membership (W-14, W-17)', () => {
    it('lists open conversations newest first', async () => {
      const older = await seedConversation({ lastMessageAt: new Date('2026-12-08T10:00:00Z') });
      const newer = await seedConversation({ lastMessageAt: new Date('2026-12-08T11:00:00Z') });
      const rows = await listQueue(db, orgId, holeId);
      expect(rows.map((r) => r.id)).toEqual([newer.id, older.id]);
    });

    it('leaves snoozed conversations out until the snooze ends', async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000);
      await seedConversation({ snoozedUntil: future });
      expect(await countQueue(db, orgId, holeId)).toBe(0);

      await seedConversation({ snoozedUntil: new Date(Date.now() - 1000) });
      expect(await countQueue(db, orgId, holeId)).toBe(1);
    });

    it('leaves done conversations out and can reopen them', async () => {
      const row = await seedConversation();
      await markConversationDone(db, {
        organizationId: orgId,
        conversationId: row.id,
        doneById: userId,
      });
      expect(await countQueue(db, orgId, holeId)).toBe(0);
      await reopenConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        reopenedById: userId,
      });
      expect(await countQueue(db, orgId, holeId)).toBe(1);
    });

    it('snoozes with a log line and returns to the queue when the time passes', async () => {
      const row = await seedConversation();
      const snoozed = await snoozeConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        until: new Date(Date.now() + 60 * 60 * 1000),
        snoozedById: userId,
      });
      expect(snoozed?.snoozedUntil).toBeInstanceOf(Date);
      expect(await countQueue(db, orgId, holeId)).toBe(0);
      const log = await listActivity(db, orgId, row.id);
      expect(log.some((e) => e.action === 'snoozed')).toBe(true);

      // CK-5: Unsnooze pulls the conversation back at once — the snooze
      // clears, the row returns to the queue, and the act is logged.
      const unsnoozed = await unsnoozeConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        unsnoozedById: userId,
      });
      expect(unsnoozed?.snoozedUntil).toBeNull();
      expect(await countQueue(db, orgId, holeId)).toBe(1);
      const logAfter = await listActivity(db, orgId, row.id);
      expect(logAfter.some((e) => e.action === 'unsnoozed')).toBe(true);
    });

    it('a holding-line conversation still shows under Needs you (A-13, W-14)', async () => {
      // Talk-to-a-person hands off with Ami's holding reply. That line
      // promises a person, so the conversation must not read as answered:
      // with no other outgoing message it stays in the needs_you filter.
      const conv = await seedConversation();
      // The live writer (visitor.ts fileHoldingReply) stores the same copy
      // in the message and the handoff, but stamps them with two separate
      // new Date() calls — so the test's timestamps deliberately differ:
      // the body is the pairing identity, not the clock.
      const holdingBody = 'Of course — I have passed this to the team.';
      await db.insert(handoff).values({
        id: 'hnd-holding',
        conversationId: conv.id,
        organizationId: orgId,
        theRule: 'Billing escalations go to a person.',
        theFacts: 'The facts.',
        holdingReplySentAt: new Date('2026-12-08T10:05:00.250Z'),
        holdingReplyBody: holdingBody,
      });
      await db.insert(message).values([
        buildMessage({
          organizationId: orgId,
          conversationId: conv.id,
          channel: 'chat',
          direction: 'incoming',
          createdAt: new Date('2026-12-08T10:00:00Z'),
        }),
        buildMessage({
          organizationId: orgId,
          conversationId: conv.id,
          channel: 'chat',
          direction: 'outgoing',
          sentByType: 'ami',
          body: holdingBody,
          createdAt: new Date('2026-12-08T10:05:00Z'),
        }),
      ]);

      expect(await countQueueRows(db, { organizationId: orgId, filter: 'needs_you' })).toBe(1);
      // A real person or Ami answer after the holding line moves it out.
      await db.insert(message).values(
        buildMessage({
          organizationId: orgId,
          conversationId: conv.id,
          channel: 'chat',
          direction: 'outgoing',
          sentByType: 'user',
          createdAt: new Date('2026-12-08T10:06:00Z'),
        }),
      );
      expect(await countQueueRows(db, { organizationId: orgId, filter: 'needs_you' })).toBe(0);
    });

    it('never crosses workspaces, even for the same pigeonhole id', async () => {
      await seedConversation();
      expect(await countQueue(db, otherOrgId, holeId)).toBe(0);
      expect((await listQueue(db, otherOrgId, holeId)).length).toBe(0);
    });
  });

  describe('move (W-18)', () => {
    it('moves the conversation and records who moved it', async () => {
      const row = await seedConversation();
      const target = must(
        (
          await db
            .insert(pigeonhole)
            .values(buildPigeonhole({ organizationId: orgId, name: 'Urgent', nameKey: 'urgent' }))
            .returning()
        )[0],
        'pigeonhole',
      );
      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        pigeonholeId: target.id,
        movedById: userId,
      });
      expect(moved?.pigeonholeId).toBe(target.id);
      const log = await listActivity(db, orgId, row.id);
      expect(log.some((e) => e.action === 'moved' && e.actorUserId === userId)).toBe(true);
    });

    it('returns undefined for another workspace\u2019s conversation', async () => {
      const other = must(
        (
          await db
            .insert(conversation)
            .values(
              buildConversation({
                organizationId: otherOrgId,
                pigeonholeId: otherHoleId,
                customerId: (await seedCustomer()).id,
              }),
            )
            .returning()
        )[0],
        'conversation',
      );
      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: other.id,
        pigeonholeId: holeId,
        movedById: userId,
      });
      expect(moved).toBeUndefined();
    });

    it('refuses to move a conversation into another workspace\u2019s pigeonhole', async () => {
      const row = await seedConversation();
      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        pigeonholeId: otherHoleId,
        movedById: userId,
      });
      expect(moved).toBeUndefined();
      const rereads = await db.select().from(conversation).where(eq(conversation.id, row.id));
      expect(must(rereads[0], 'conversation').pigeonholeId).toBe(holeId);
      // Nothing was moved, so nothing was logged.
      expect(await listActivity(db, orgId, row.id)).toEqual([]);
    });
  });

  describe('assign (W-16)', () => {
    it('assigns to a member of the workspace and records who assigned it', async () => {
      const row = await seedConversation();
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId, role: 'member' }));
      const assigned = await assignConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        assignedToId: userId,
        assignedById: userId,
      });
      expect(assigned?.assignedToId).toBe(userId);
      const log = await listActivity(db, orgId, row.id);
      expect(log.some((e) => e.action === 'assigned' && e.actorUserId === userId)).toBe(true);
    });

    it('returns undefined when the assignee is not a member of the workspace', async () => {
      const row = await seedConversation();
      await db
        .insert(member)
        .values(buildMember({ organizationId: otherOrgId, userId: otherUserId, role: 'member' }));
      const assigned = await assignConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        assignedToId: otherUserId,
        assignedById: userId,
      });
      expect(assigned).toBeUndefined();
      const rereads = await db.select().from(conversation).where(eq(conversation.id, row.id));
      expect(must(rereads[0], 'conversation').assignedToId).toBeNull();
    });

    it('returns undefined for another workspace\u2019s conversation', async () => {
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId, role: 'member' }));
      const other = must(
        (
          await db
            .insert(conversation)
            .values(
              buildConversation({
                organizationId: otherOrgId,
                pigeonholeId: otherHoleId,
                customerId: otherCustomerId,
              }),
            )
            .returning()
        )[0],
        'conversation',
      );
      const assigned = await assignConversation(db, {
        organizationId: orgId,
        conversationId: other.id,
        assignedToId: userId,
        assignedById: userId,
      });
      expect(assigned).toBeUndefined();
      const rereads = await db.select().from(conversation).where(eq(conversation.id, other.id));
      expect(must(rereads[0], 'conversation').assignedToId).toBeNull();
    });
  });

  describe('Ami drafts (W-23 to W-27, W-31, W-32)', () => {
    it('sets an earlier draft aside so exactly one is active', async () => {
      const conv = await seedConversation();
      const first = await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'first',
      });
      await createAmiDraft(db, {
        id: 'draft-2',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'second',
      });
      expect(
        (await getActiveDraft(db, { organizationId: orgId, conversationId: conv.id }))?.id,
      ).toBe('draft-2');
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, first.id));
      expect(must(rereads[0], 'draft').status).toBe('set_aside');
    });

    it('approves once: the second approval gets undefined (W-32)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      const first = await approveDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: userId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      expect(first?.status).toBe('pending_send');
      const second = await approveDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: otherUserId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      expect(second).toBeUndefined();
    });

    it('undoes an approval inside the window and not after (W-25)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      await approveDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: userId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      const undone = await undoDraftSend(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        undoneById: userId,
      });
      expect(undone?.status).toBe('draft');

      // Past the deadline the undo is refused.
      await approveDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: userId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      await db
        .update(amiDraft)
        .set({ undoDeadline: new Date(Date.now() - 1000) })
        .where(eq(amiDraft.id, 'draft-1'));
      const late = await undoDraftSend(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        undoneById: userId,
      });
      expect(late).toBeUndefined();
    });

    it('logs the approval line for the record (W-42)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      await approveDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: userId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      const log = await listActivity(db, orgId, conv.id);
      expect(log.map((e) => e.action)).toEqual(['approved']);
    });
  });

  describe('drafts never cross workspaces (audit finding 2)', () => {
    /** A conversation the other workspace owns, with its own customer and hole. */
    async function seedForeignConversation() {
      const rows = await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: otherOrgId,
            pigeonholeId: otherHoleId,
            customerId: otherCustomerId,
          }),
        )
        .returning();
      return must(rows[0], 'conversation');
    }

    it('createAmiDraft leaves a foreign conversation\u2019s drafts alone', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      // The attacker's workspace calls with the victim conversation's id.
      await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: foreign.id,
        body: 'mine',
      });

      // The victim's active draft was not set aside by the foreign call.
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('draft');
    });

    it('approveDraft does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      const approved = await approveDraft(db, {
        organizationId: orgId,
        draftId: 'foreign-1',
        approvedById: userId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });
      expect(approved).toBeUndefined();
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('draft');
    });

    it('undoDraftSend does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });
      await approveDraft(db, {
        organizationId: otherOrgId,
        draftId: 'foreign-1',
        approvedById: otherUserId,
        refundApproved: false,
        undoDeadline: new Date(Date.now() + 10_000),
      });

      const undone = await undoDraftSend(db, {
        organizationId: orgId,
        draftId: 'foreign-1',
        undoneById: userId,
      });
      expect(undone).toBeUndefined();
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('pending_send');
    });

    it('setDraftAside does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      expect(await setDraftAside(db, { organizationId: orgId, draftId: 'foreign-1' })).toBe(false);
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('draft');
    });

    it('editDraft does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      const edited = await editDraft(db, {
        organizationId: orgId,
        draftId: 'foreign-1',
        body: 'attacker text',
        editedById: userId,
      });
      expect(edited).toBeUndefined();
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').body).toBe('theirs');
    });

    it('retryDraftForSend does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });
      await db
        .update(amiDraft)
        .set({ status: 'failed', failureMessage: 'provider refused' })
        .where(eq(amiDraft.id, 'foreign-1'));

      const retried = await retryDraftForSend(db, {
        organizationId: orgId,
        draftId: 'foreign-1',
        undoDeadline: new Date(Date.now() + 10_000),
      });
      expect(retried).toBeUndefined();
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('failed');
    });

    it('markDraftSendAlone does nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      const marked = await markDraftSendAlone(db, {
        organizationId: orgId,
        draftId: 'foreign-1',
        now: new Date(),
      });
      expect(marked).toBeUndefined();
      const rereads = await db.select().from(amiDraft).where(eq(amiDraft.id, 'foreign-1'));
      expect(must(rereads[0], 'draft').status).toBe('draft');

      // The owner's workspace still marks it send-alone.
      const ownerMarked = await markDraftSendAlone(db, {
        organizationId: otherOrgId,
        draftId: 'foreign-1',
        now: new Date(),
      });
      expect(ownerMarked?.status).toBe('pending_send');
    });

    it('getActiveDraft and getLatestDraft read nothing from another workspace\u2019s conversation', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      expect(
        await getActiveDraft(db, { organizationId: orgId, conversationId: foreign.id }),
      ).toBeUndefined();
      expect(
        await getLatestDraft(db, { organizationId: orgId, conversationId: foreign.id }),
      ).toBeUndefined();
      // The caller's own workspace still reads its drafts.
      const mine = await seedConversation();
      await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: mine.id,
        body: 'mine',
      });
      expect(
        (await getActiveDraft(db, { organizationId: orgId, conversationId: mine.id }))?.body,
      ).toBe('mine');
      expect(
        (await getLatestDraft(db, { organizationId: orgId, conversationId: mine.id }))?.body,
      ).toBe('mine');
    });

    it('listFactsForDraft returns nothing for another workspace\u2019s draft id', async () => {
      const foreign = await seedForeignConversation();
      await createAmiDraft(db, {
        id: 'foreign-1',
        organizationId: otherOrgId,
        conversationId: foreign.id,
        body: 'theirs',
      });

      expect(await listFactsForDraft(db, { organizationId: orgId, draftId: 'foreign-1' })).toEqual(
        [],
      );
    });
  });

  describe('activity log (W-42)', () => {
    it('is append only in the data-access layer', async () => {
      const conv = await seedConversation();
      await recordActivity(
        db,
        buildActivityLogEntry({ organizationId: orgId, conversationId: conv.id }),
      );
      const log = await listActivity(db, orgId, conv.id);
      expect(log).toHaveLength(1);
      // The module exports no update or delete for the log: its surface is
      // recordActivity and listActivity alone, pinned by this import list.
      expect(
        Object.keys(await import('./inbox'))
          .filter((k) => /activity/i.test(k))
          .sort(),
      ).toEqual(['listActivity', 'recordActivity']);
    });
  });

  describe('messages (W-16)', () => {
    it('lists the thread oldest first across channels', async () => {
      const conv = await seedConversation();
      await db.insert(message).values([
        buildMessage({
          conversationId: conv.id,
          organizationId: orgId,
          channel: 'gmail',
          createdAt: new Date('2026-12-08T10:00:00Z'),
        }),
        buildMessage({
          conversationId: conv.id,
          organizationId: orgId,
          channel: 'slack',
          direction: 'outgoing',
          sentByType: 'ami',
          createdAt: new Date('2026-12-08T10:01:00Z'),
        }),
        buildMessage({
          conversationId: conv.id,
          organizationId: orgId,
          channel: 'chat_widget',
          createdAt: new Date('2026-12-08T10:02:00Z'),
        }),
      ]);
      const rows = await listMessages(db, orgId, conv.id);
      expect(rows.map((r) => r.channel)).toEqual(['gmail', 'slack', 'chat_widget']);
    });
  });

  describe('sidebar counts (W-12)', () => {
    it('pairs each pigeonhole with its open count', async () => {
      await seedConversation();
      await seedConversation();
      const counts = await listPigeonholesWithCounts(db, orgId);
      expect(counts).toHaveLength(1);
      expect(counts[0]?.open).toBe(2);
      expect(counts[0]?.hole.nameKey).toBe('billing');
    });
  });

  describe('find (W-19)', () => {
    it('matches text inside one workspace only', async () => {
      const mine = await seedConversation({ subject: 'Where is my refund?' });
      await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: otherOrgId,
            pigeonholeId: otherHoleId,
            customerId: (await seedCustomer()).id,
            subject: 'Where is my refund?',
          }),
        )
        .returning();
      const rows = await findConversationRows(db, orgId, 'refund');
      expect(rows.map((r) => r.conversation.id)).toEqual([mine?.id]);
      expect(await findConversationRows(db, orgId, 'nowhere')).toEqual([]);
    });
  });
});

describe('a member with two memberships (W-76)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
  });

  afterAll(async () => {
    await client?.close();
  });

  it("reads the joined workspace's queue — the same workspace the sidebar counts", async () => {
    // The joined workspace's organization is the older one, but its
    // membership is the newest — the invite they accepted last is where
    // they land (OD-9 S-4, decision 0020).
    const orgs = await db
      .insert(organization)
      .values([
        buildOrganization({ name: 'Joined Workspace', createdAt: new Date('2026-11-01') }),
        buildOrganization({ name: 'Auto Workspace', createdAt: new Date('2026-12-01') }),
      ])
      .returning();
    const joinedOrgId = must(orgs[0], 'organization').id;
    const autoOrgId = must(orgs[1], 'organization').id;
    const users = await db.insert(user).values(buildUser()).returning();
    const memberUserId = must(users[0], 'user').id;
    await db.insert(member).values([
      buildMember({
        organizationId: autoOrgId,
        userId: memberUserId,
        role: 'owner',
        createdAt: new Date('2026-12-01'),
      }),
      buildMember({
        organizationId: joinedOrgId,
        userId: memberUserId,
        role: 'member',
        createdAt: new Date('2026-12-08'),
      }),
    ]);
    const holes = await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: joinedOrgId }))
      .returning();
    const joinedHoleId = must(holes[0], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: joinedOrgId }))
      .returning();
    const conversations = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: joinedOrgId,
          pigeonholeId: joinedHoleId,
          customerId: must(customers[0], 'customer').id,
        }),
      )
      .returning();
    const seeded = must(conversations[0], 'conversation');

    // Every resolver picks the joined workspace — newest membership first
    // (decision 0020) — so the member's queue reads land where their
    // sidebar counts do.
    const resolved = await getWorkspaceIdForUser(db, memberUserId);
    expect(resolved).toBe(joinedOrgId);
    const rows = await listQueue(db, joinedOrgId, joinedHoleId);
    expect(rows.map((row) => row.id)).toEqual([seeded.id]);
  });
});
