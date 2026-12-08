import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  approveAndSendDraft,
  countQueue,
  createAmiDraft,
  findConversations,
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
  undoDraftSend,
} from './inbox';
import {
  buildActivityLogEntry,
  buildAmiDraft,
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { amiDraft, conversation, customer, message, organization, pigeonhole, user } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('inbox data access (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let otherHoleId: string;
  let userId: string;
  let otherUserId: string;

  beforeEach(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    const [actor, otherActor] = await db
      .insert(user)
      .values([buildUser(), buildUser()])
      .returning();
    userId = actor.id;
    otherUserId = otherActor.id;
    const [org, otherOrg] = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    const [hole, otherHole] = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: org.id, sortOrder: 0 }),
        buildPigeonhole({ organizationId: otherOrg.id, sortOrder: 0 }),
      ])
      .returning();
    orgId = org.id;
    otherOrgId = otherOrg.id;
    holeId = hole.id;
    otherHoleId = otherHole.id;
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
    return rows[0];
  }

  let customerSeq = 0;
  async function seedCustomer() {
    customerSeq += 1;
    const rows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    return rows[0];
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
      await markConversationDone(db, { organizationId: orgId, conversationId: row.id, doneById: userId });
      expect(await countQueue(db, orgId, holeId)).toBe(0);
      await reopenConversation(db, orgId, row.id);
      expect(await countQueue(db, orgId, holeId)).toBe(1);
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
      const target = await db
        .insert(pigeonhole)
        .values(buildPigeonhole({ organizationId: orgId, name: 'Urgent', nameKey: 'urgent' }))
        .returning();
      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        pigeonholeId: target[0].id,
        movedById: userId,
      });
      expect(moved?.pigeonholeId).toBe(target[0].id);
      const log = await listActivity(db, orgId, row.id);
      expect(log.some((e) => e.action === 'moved' && e.actorUserId === userId)).toBe(true);
    });

    it('returns undefined for another workspace\u2019s conversation', async () => {
      const other = await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: otherOrgId,
            pigeonholeId: otherHoleId,
            customerId: (await seedCustomer()).id,
          }),
        )
        .returning();
      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: other[0].id,
        pigeonholeId: holeId,
        movedById: userId,
      });
      expect(moved).toBeUndefined();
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
      expect((await getActiveDraft(db, conv.id))?.id).toBe('draft-2');
      const [reread] = await db.select().from(amiDraft).where(eq(amiDraft.id, first.id));
      expect(reread?.status).toBe('set_aside');
    });

    it('sends once: the second approval gets undefined (W-32)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      const first = await approveAndSendDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: userId,
      });
      expect(first?.status).toBe('sent');
      const second = await approveAndSendDraft(db, {
        organizationId: orgId,
        draftId: 'draft-1',
        approvedById: otherUserId,
      });
      expect(second).toBeUndefined();
    });

    it('undoes a send inside the window and not after (W-25)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      await db
        .update(amiDraft)
        .set({ undoDeadline: new Date(Date.now() + 10_000) })
        .where(eq(amiDraft.id, 'draft-1'));
      await approveAndSendDraft(db, { organizationId: orgId, draftId: 'draft-1', approvedById: userId });
      const undone = await undoDraftSend(db, { organizationId: orgId, draftId: 'draft-1', undoneById: userId });
      expect(undone?.status).toBe('draft');
      expect(undone?.sentAt).toBeNull();

      // Past the deadline the undo is refused.
      await approveAndSendDraft(db, { organizationId: orgId, draftId: 'draft-1', approvedById: userId });
      await db
        .update(amiDraft)
        .set({ undoDeadline: new Date(Date.now() - 1000) })
        .where(eq(amiDraft.id, 'draft-1'));
      const late = await undoDraftSend(db, { organizationId: orgId, draftId: 'draft-1', undoneById: userId });
      expect(late).toBeUndefined();
    });

    it('logs approved and sent lines for the record (W-42)', async () => {
      const conv = await seedConversation();
      await createAmiDraft(db, {
        id: 'draft-1',
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      await approveAndSendDraft(db, { organizationId: orgId, draftId: 'draft-1', approvedById: userId });
      const log = await listActivity(db, orgId, conv.id);
      expect(log.map((e) => e.action).sort()).toEqual(['approved', 'sent']);
    });
  });

  describe('activity log (W-42)', () => {
    it('is append only in the data-access layer', async () => {
      const conv = await seedConversation();
      await recordActivity(db, buildActivityLogEntry({ organizationId: orgId, conversationId: conv.id }));
      const log = await listActivity(db, orgId, conv.id);
      expect(log).toHaveLength(1);
      // The module exports no update or delete for the log: its surface is
      // recordActivity and listActivity alone, pinned by this import list.
      expect(Object.keys(await import('./inbox')).filter((k) => /activity/i.test(k)).sort()).toEqual([
        'listActivity',
        'recordActivity',
      ]);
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
      expect(counts[0].open).toBe(2);
      expect(counts[0].hole.nameKey).toBe('billing');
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
      const rows = await findConversations(db, orgId, 'refund');
      expect(rows.map((r) => r.id)).toEqual([mine.id]);
      expect(await findConversations(db, orgId, 'nowhere')).toEqual([]);
    });
  });
});
