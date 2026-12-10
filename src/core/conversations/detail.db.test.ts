/** The conversation detail against migrated PGlite (W-16). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { getConversationDetail } from './detail';
import { move } from './actions';
import { conversation, customer, message, organization, pigeonhole, user } from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { recordActivity } from '@/data-access/inbox';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('conversation detail (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let conversationId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db
      .insert(user)
      .values([buildUser({ name: 'Wren Castellanos' }), buildUser({ name: 'Ami Handler' })])
      .returning();
    const wrenId = must(users[0], 'Wren').id;
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, name: 'Billing', nameKey: 'billing' }),
        buildPigeonhole({ organizationId: otherOrgId, name: 'Bug', nameKey: 'bug' }),
      ])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values(
        buildCustomer({
          organizationId: orgId,
          name: 'Nell Abara',
          company: 'Fieldnote Studio',
          plan: 'Team',
          customerSince: new Date('2025-03-01T00:00:00Z'),
        }),
      )
      .returning();
    const customerId = must(customers[0], 'customer').id;

    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          subject: 'I was charged twice this month',
          sortConfidence: 98,
          assignedToId: wrenId,
        }),
      )
      .returning();
    conversationId = must(rows[0], 'conversation').id;

    // A second conversation for the same customer: W-16's "3 conversations".
    await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          subject: 'An older conversation',
        }),
      )
      .returning();

    await db.insert(message).values([
      buildMessage({
        conversationId,
        organizationId: orgId,
        direction: 'incoming',
        channel: 'gmail',
        body: 'Hi, I was charged twice.',
      }),
      buildMessage({
        conversationId,
        organizationId: orgId,
        direction: 'outgoing',
        channel: 'gmail',
        sentByType: 'ami',
        body: 'Ami replied.',
      }),
      buildMessage({
        conversationId,
        organizationId: orgId,
        direction: 'outgoing',
        channel: 'chat',
        sentByType: 'user',
        sentByUserId: wrenId,
        body: 'Wren followed up.',
      }),
    ]);
  });

  afterAll(async () => {
    await client?.close();
  });

  it('returns subject, pigeonhole chip, confidence, assignee and customer details', async () => {
    const detail = must(await getConversationDetail(db, orgId, conversationId), 'detail');
    expect(detail.subject).toBe('I was charged twice this month');
    expect(detail.pigeonhole).toEqual({
      id: holeId,
      name: 'Billing',
      color: 'gray',
      autonomy: 'draft_only',
      confidenceThreshold: 60,
    });
    expect(detail.sortConfidence).toBe(98);
    expect(detail.assignedTo?.name).toBe('Wren Castellanos');
    expect(detail.customer).toMatchObject({
      name: 'Nell Abara',
      company: 'Fieldnote Studio',
      plan: 'Team',
      conversationCount: 2,
    });
    expect(detail.customer.customerSince).toEqual(new Date('2025-03-01T00:00:00Z'));
  });

  it('lists the thread oldest first with each message channel and sender', async () => {
    const detail = must(await getConversationDetail(db, orgId, conversationId), 'detail');
    expect(detail.messages.map((m) => [m.channel, m.sentBy, m.direction])).toEqual([
      ['gmail', null, 'incoming'],
      ['gmail', 'Ami', 'outgoing'],
      ['chat', 'Wren Castellanos', 'outgoing'],
    ]);
  });

  it('null confidence means a person sorted it (W-16)', async () => {
    const detail = must(await getConversationDetail(db, orgId, conversationId), 'detail');
    expect(detail.sortConfidence).toBe(98); // Ami sorted this one.

    // A conversation sorted by a person carries no confidence.
    const personSorted = await db
      .select()
      .from(conversation)
      .where(eq(conversation.subject, 'An older conversation'));
    const olderId = must(personSorted[0], 'older conversation').id;
    const olderDetail = must(await getConversationDetail(db, orgId, olderId), 'older detail');
    expect(olderDetail.sortConfidence).toBeNull();
  });

  it('another workspace\u2019s conversation id is undefined here', async () => {
    // A conversation in the other org with the same id is unreachable; an
    // unknown id is undefined too.
    expect(await getConversationDetail(db, otherOrgId, conversationId)).toBeUndefined();
  });

  it("#247: a reserved hole with a legacy stored 'draft_only' resolves to its reserved behavior", async () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the stored-level read drew the
    // draft header's "Needs a human is set to Draft only" and left the
    // composer unpauseable. The slug — not the stored level — decides.
    const [reservedRows] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
        }),
      )
      .returning();
    const reservedId = must(reservedRows, 'pigeonhole').id;
    const convRows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: reservedId,
          customerId: must(
            (await db.select().from(customer).where(eq(customer.organizationId, orgId)))[0],
            'customer',
          ).id,
          subject: 'A contract question',
        }),
      )
      .returning();
    const reservedConversationId = must(convRows[0], 'conversation').id;

    const detail = must(
      await getConversationDetail(db, orgId, reservedConversationId),
      'reserved detail',
    );
    // The header line reads the reserved behavior, and the composer pause
    // (amiMayDraft on this value) holds — no Draft only anywhere.
    expect(detail.pigeonhole.autonomy).toBe('never');
  });

  it("surfaces the newest person's move for the header chip (the Dec 10 retest)", async () => {
    // Before any routing act the chip has no mover to name.
    const before = must(await getConversationDetail(db, orgId, conversationId), 'before detail');
    expect(before.lastPersonMove).toBeNull();

    // A person moves the Ami-sorted conversation to a second hole in the
    // same workspace: the move appends the 'moved' act (W-18/W-42) and the
    // detail must carry the mover's name for the "Moved by ..." chip.
    const target = await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId, name: 'How-to', nameKey: 'how-to' }))
      .returning();
    const targetId = must(target[0], 'target hole').id;
    const wren = await db.select().from(user).where(eq(user.name, 'Wren Castellanos'));
    expect(
      await move(db, {
        organizationId: orgId,
        conversationId,
        pigeonholeId: targetId,
        userId: must(wren[0], 'Wren').id,
      }),
    ).toBe('done');
    const moved = must(await getConversationDetail(db, orgId, conversationId), 'moved detail');
    expect(moved.lastPersonMove).toEqual({ movedByName: 'Wren Castellanos' });

    // Ami sorting again is the newest routing act, so the person's move no
    // longer speaks for the conversation.
    await recordActivity(db, {
      organizationId: orgId,
      conversationId,
      action: 'sorted',
      actorType: 'ami',
    });
    const resorted = must(
      await getConversationDetail(db, orgId, conversationId),
      'resorted detail',
    );
    expect(resorted.lastPersonMove).toBeNull();
  });
});
