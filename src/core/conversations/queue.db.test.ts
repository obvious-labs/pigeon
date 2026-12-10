/**
 * Queue lists, counts and the sidebar against migrated PGlite (decision
 * 0010), using the F2 factories — never the seed (W-12 to W-14, W-17, W-18).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  countInboxRows,
  countPigeonholeRows,
  getInboxSidebar,
  listInboxRows,
  listPigeonholeRows,
  SHOOED_NAME_KEY,
} from './queue';
import {
  markConversationDone,
  moveConversation,
  reopenConversation,
  snoozeConversation,
} from '@/data-access/inbox';
import {
  activityLog,
  amiDraft,
  conversation,
  customer,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import {
  buildAmiDraft,
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('conversation queues and sidebar (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let bugId: string;
  let shooedId: string;
  let otherHoleId: string;
  let userId: string;
  let customerId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values([buildUser()]).returning();
    userId = must(users[0], 'user').id;
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, name: 'Bug', nameKey: 'bug', sortOrder: 0 }),
        buildPigeonhole({
          organizationId: orgId,
          name: 'Shooed',
          nameKey: SHOOED_NAME_KEY,
          sortOrder: 1,
        }),
        buildPigeonhole({
          organizationId: orgId,
          name: 'Billing',
          nameKey: 'billing',
          sortOrder: 2,
        }),
        buildPigeonhole({ organizationId: otherOrgId, name: 'Bug', nameKey: 'bug', sortOrder: 0 }),
      ])
      .returning();
    bugId = must(holes[0], 'Bug').id;
    shooedId = must(holes[1], 'Shooed').id;
    otherHoleId = must(holes[2], 'Billing').id;
    const customers = await db
      .insert(customer)
      .values([buildCustomer({ organizationId: orgId })])
      .returning();
    customerId = must(customers[0], 'customer').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedConversation(
    overrides: Parameters<typeof buildConversation>[0] = {},
    messageBody = 'Hi, I was charged twice this month.',
  ) {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: bugId,
          customerId,
          ...overrides,
        }),
      )
      .returning();
    const row = must(rows[0], 'conversation');
    if (messageBody !== '') {
      await db
        .insert(message)
        .values(
          buildMessage({
            conversationId: row.id,
            organizationId: orgId,
            body: messageBody,
          }),
        )
        .returning();
    }
    return row;
  }

  async function seedOtherOrgConversation(subject: string) {
    const otherCustomers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: otherOrgId }))
      .returning();
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: otherOrgId,
          // Deliberately shares a pigeonhole id with our org: the org filter,
          // not the hole, must keep this row out (F2 note, W-63).
          pigeonholeId: bugId,
          customerId: must(otherCustomers[0], 'other customer').id,
          subject,
        }),
      )
      .returning();
    return must(rows[0], 'other conversation');
  }

  describe('the row shape (W-15)', () => {
    it('carries customer, time, subject, message start and chip, newest first', async () => {
      const older = await seedConversation(
        { subject: 'Older question', lastMessageAt: new Date('2026-12-08T09:00:00Z') },
        'Hi, an older question.',
      );
      const newer = await seedConversation(
        { subject: 'Newer question', lastMessageAt: new Date('2026-12-08T10:00:00Z') },
        'Hi, a newer question.',
      );

      const rows = await listInboxRows(db, orgId);
      expect(rows.map((r) => r.id)).toEqual([newer.id, older.id]);
      for (const row of rows) {
        expect(row.customerName).toContain('Nell Abara');
        expect(row.subject).toBeTruthy();
        expect(row.messageStart).toMatch(/^Hi, /);
        expect(row.at).toBeInstanceOf(Date);
        expect(row.chip).toBe('Needs you');
        expect(row.pigeonholeId).toBe(bugId);
      }
    });

    it('derives each of the four chips from the thread state', async () => {
      await seedConversation({ subject: 'untouched' });
      const drafted = await seedConversation({ subject: 'drafted' });
      await db
        .insert(amiDraft)
        .values(buildAmiDraft({ conversationId: drafted.id, body: 'A draft' }));
      const sentByAmi = await seedConversation({ subject: 'sent by ami' });
      await db.insert(message).values(
        buildMessage({
          conversationId: sentByAmi.id,
          organizationId: orgId,
          direction: 'outgoing',
          sentByType: 'ami',
          body: 'Ami replied',
        }),
      );
      const sentByWren = await seedConversation({ subject: 'sent by wren' });
      await db.insert(message).values(
        buildMessage({
          conversationId: sentByWren.id,
          organizationId: orgId,
          direction: 'outgoing',
          sentByType: 'user',
          sentByUserId: userId,
          body: 'Wren replied',
        }),
      );
      // U-21: the chip names whoever actually sent it, not the hole owner.
      const imanis = await db
        .insert(user)
        .values([buildUser({ name: 'Imani Okafor' })])
        .returning();
      const sentByImani = await seedConversation({ subject: 'sent by imani' });
      await db.insert(message).values(
        buildMessage({
          conversationId: sentByImani.id,
          organizationId: orgId,
          direction: 'outgoing',
          sentByType: 'user',
          sentByUserId: must(imanis[0], 'Imani').id,
          body: 'Imani replied',
        }),
      );

      const chips = new Map((await listInboxRows(db, orgId)).map((r) => [r.subject, r.chip]));
      expect(chips.get('untouched')).toBe('Needs you');
      expect(chips.get('drafted')).toBe('Ami drafted');
      expect(chips.get('sent by ami')).toBe('Sent by Ami');
      expect(chips.get('sent by wren')).toBe('Sent by Wren');
      expect(chips.get('sent by imani')).toBe('Sent by Imani');
    });

    it('a conversation with no message shows an empty start', async () => {
      await seedConversation({ subject: 'bare' }, '');
      const rows = await listInboxRows(db, orgId);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.messageStart).toBe('');
    });
  });

  describe('the main inbox and Shooed (W-13)', () => {
    it('excludes Shooed from the main inbox and its count', async () => {
      await seedConversation({
        subject: 'in Bug',
        lastMessageAt: new Date('2026-12-08T10:00:00Z'),
      });
      await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: orgId,
            pigeonholeId: otherHoleId,
            customerId,
            subject: 'in Billing',
            lastMessageAt: new Date('2026-12-08T09:00:00Z'),
          }),
        )
        .returning();
      const shooed = await seedConversation(
        { pigeonholeId: shooedId, subject: 'shooed spam' },
        'Buy my cold pitch.',
      );

      const inboxRows = await listInboxRows(db, orgId);
      expect(inboxRows.map((r) => r.subject)).toEqual(['in Bug', 'in Billing']);
      expect(await countInboxRows(db, orgId)).toBe(2);

      // Present only in its own queue (W-13).
      const shooedRows = await listPigeonholeRows(db, orgId, shooedId);
      expect(shooedRows.map((r) => r.id)).toEqual([shooed.id]);
      expect(await countPigeonholeRows(db, orgId, shooedId)).toBe(1);

      // The sidebar's inbox number excludes Shooed (the prototype's 61).
      const sidebar = await getInboxSidebar(db, orgId);
      expect(sidebar.inboxOpen).toBe(2);
      const shooedSummary = sidebar.pigeonholes.find((h) => h.nameKey === SHOOED_NAME_KEY);
      expect(shooedSummary?.open).toBe(1);
      expect(shooedSummary?.name).toBe('Shooed');
    });
  });

  describe('queue filters (W-14)', () => {
    beforeEach(async () => {
      await seedConversation({ subject: 'untouched' });
      const drafted = await seedConversation({ subject: 'with draft' });
      await db
        .insert(amiDraft)
        .values(buildAmiDraft({ conversationId: drafted.id, body: 'A draft' }));
      const sentByAmi = await seedConversation({ subject: 'ami sent' });
      await db.insert(message).values(
        buildMessage({
          conversationId: sentByAmi.id,
          organizationId: orgId,
          direction: 'outgoing',
          sentByType: 'ami',
          body: 'Ami replied',
        }),
      );
      const sentByWren = await seedConversation({ subject: 'wren sent' });
      await db.insert(message).values(
        buildMessage({
          conversationId: sentByWren.id,
          organizationId: orgId,
          direction: 'outgoing',
          sentByType: 'user',
          sentByUserId: userId,
          body: 'Wren replied',
        }),
      );
      await seedConversation({
        subject: 'snoozed',
        snoozedUntil: new Date(Date.now() + 60_000),
      });
      await seedConversation({ subject: 'done', status: 'done', doneAt: new Date() });
    });

    it('All is the sidebar number: open, not snoozed, not done', async () => {
      const rows = await listInboxRows(db, orgId, 'all');
      expect(rows.map((r) => r.subject).sort()).toEqual(
        ['untouched', 'with draft', 'ami sent', 'wren sent'].sort(),
      );
      expect(await countInboxRows(db, orgId, 'all')).toBe(4);
    });

    it('Needs you: no draft, no reply', async () => {
      const rows = await listInboxRows(db, orgId, 'needs_you');
      expect(rows.map((r) => r.subject)).toEqual(['untouched']);
      expect(await countInboxRows(db, orgId, 'needs_you')).toBe(1);
    });

    it('Ami handled: draft waiting or Ami sent the last reply', async () => {
      const rows = await listInboxRows(db, orgId, 'ami_handled');
      expect(rows.map((r) => r.subject).sort()).toEqual(['with draft', 'ami sent'].sort());
      expect(await countInboxRows(db, orgId, 'ami_handled')).toBe(2);
    });

    it('Snoozed: only the future-snoozed row, done excluded', async () => {
      const rows = await listInboxRows(db, orgId, 'snoozed');
      expect(rows.map((r) => r.subject)).toEqual(['snoozed']);
      expect(await countInboxRows(db, orgId, 'snoozed')).toBe(1);
    });

    it('Done: only done rows', async () => {
      const rows = await listInboxRows(db, orgId, 'done');
      expect(rows.map((r) => r.subject)).toEqual(['done']);
      expect(await countInboxRows(db, orgId, 'done')).toBe(1);
    });

    it('a pigeonhole queue filters within that hole only', async () => {
      const rows = await listPigeonholeRows(db, orgId, bugId, 'needs_you');
      expect(rows.map((r) => r.subject)).toEqual(['untouched']);
      expect(await countPigeonholeRows(db, orgId, bugId, 'all')).toBe(4);
    });
  });

  describe('snooze, done, move (W-17, W-18)', () => {
    it('snooze leaves the queue and count and returns when the snooze ends', async () => {
      const row = await seedConversation({ subject: 'snooze me' });
      await snoozeConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        until: new Date(Date.now() + 60_000),
        snoozedById: userId,
      });
      expect(await listInboxRows(db, orgId)).toHaveLength(0);
      expect(await countInboxRows(db, orgId)).toBe(0);

      // The snooze ends: membership is computed from snoozedUntil, so the
      // row is back without any job running.
      await db
        .update(conversation)
        .set({ snoozedUntil: new Date(Date.now() - 1000) })
        .where(eq(conversation.id, row.id));
      expect(await countInboxRows(db, orgId)).toBe(1);
    });

    it('mark done leaves the queue and Done can reopen it', async () => {
      const row = await seedConversation({ subject: 'done me' });
      await markConversationDone(db, {
        organizationId: orgId,
        conversationId: row.id,
        doneById: userId,
      });
      expect(await countInboxRows(db, orgId)).toBe(0);
      const doneRows = await listInboxRows(db, orgId, 'done');
      expect(doneRows.map((r) => r.id)).toEqual([row.id]);

      await reopenConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        reopenedById: userId,
      });
      expect(await countInboxRows(db, orgId)).toBe(1);
      expect(await countInboxRows(db, orgId, 'done')).toBe(0);
    });

    it('move changes both counts at once and logs who moved it', async () => {
      const row = await seedConversation({ subject: 'move me' });
      const before = await getInboxSidebar(db, orgId);

      const moved = await moveConversation(db, {
        organizationId: orgId,
        conversationId: row.id,
        pigeonholeId: otherHoleId,
        movedById: userId,
      });
      expect(moved?.pigeonholeId).toBe(otherHoleId);

      const after = await getInboxSidebar(db, orgId);
      const bugBefore = must(
        before.pigeonholes.find((h) => h.id === bugId),
        'Bug before',
      );
      const billingBefore = must(
        before.pigeonholes.find((h) => h.id === otherHoleId),
        'Billing before',
      );
      const bugAfter = must(
        after.pigeonholes.find((h) => h.id === bugId),
        'Bug after',
      );
      const billingAfter = must(
        after.pigeonholes.find((h) => h.id === otherHoleId),
        'Billing after',
      );
      expect(bugBefore.open - bugAfter.open).toBe(1);
      expect(billingAfter.open - billingBefore.open).toBe(1);
      expect(after.inboxOpen).toBe(before.inboxOpen);

      // W-42: the log line says who moved it.
      const log = await db.select().from(activityLog);
      const movedLine = log.find(
        (entry) => entry.conversationId === row.id && entry.action === 'moved',
      );
      expect(movedLine?.actorUserId).toBe(userId);
      expect(movedLine?.actorType).toBe('user');
    });

    it('never crosses workspaces, even sharing a pigeonhole id', async () => {
      const theirs = await seedOtherOrgConversation('their conversation');
      await seedConversation({ subject: 'my conversation' });

      expect((await listInboxRows(db, orgId)).map((r) => r.subject)).toEqual(['my conversation']);
      expect(await countInboxRows(db, orgId)).toBe(1);
      expect(await countPigeonholeRows(db, orgId, bugId)).toBe(1);
      expect((await listInboxRows(db, otherOrgId)).map((r) => r.id)).toEqual([theirs.id]);
    });
  });
});
