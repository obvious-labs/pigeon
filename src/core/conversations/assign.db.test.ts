/** Assigning a conversation to a person, against migrated PGlite (W-16). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { assign, unassign } from './actions';
import { getConversationDetail } from './detail';
import { listActivity } from '@/data-access/inbox';
import { conversation, customer, member, organization, pigeonhole, user } from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMember,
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

describe('assign (seeded PGlite, W-16)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let conversationId: string;
  let wrenId: string;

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
    wrenId = must(users[0], 'Wren').id;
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
    // Assignees are teammates: Wren is a member of the workspace the
    // conversation belongs to (assignConversation checks the target).
    await db.insert(member).values(buildMember({ organizationId: orgId, userId: wrenId }));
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
        }),
      )
      .returning();
    conversationId = must(rows[0], 'conversation').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  it('persists the assignment and the detail reads it back', async () => {
    const outcome = await assign(db, {
      organizationId: orgId,
      conversationId,
      assignedToId: wrenId,
      userId: wrenId,
    });
    expect(outcome).toBe('done');

    const detail = must(
      await getConversationDetail(db, orgId, conversationId),
      'conversation detail',
    );
    expect(detail.assignedTo).toEqual({ id: wrenId, name: 'Wren Castellanos' });
  });

  it('writes one assigned line to the activity log (W-42)', async () => {
    await assign(db, {
      organizationId: orgId,
      conversationId,
      assignedToId: wrenId,
      userId: wrenId,
    });
    const log = await listActivity(db, orgId, conversationId);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ action: 'assigned', actorType: 'user', actorUserId: wrenId });
  });

  it("refuses another workspace's conversation", async () => {
    const outcome = await assign(db, {
      organizationId: otherOrgId,
      conversationId,
      assignedToId: wrenId,
      userId: wrenId,
    });
    expect(outcome).toBe('not_found');
  });

  // CK-6: a mistaken assignment is not permanent.
  it('unassign clears the assignee and the detail reads Nobody', async () => {
    await assign(db, {
      organizationId: orgId,
      conversationId,
      assignedToId: wrenId,
      userId: wrenId,
    });
    const outcome = await unassign(db, {
      organizationId: orgId,
      conversationId,
      userId: wrenId,
    });
    expect(outcome).toBe('done');

    const detail = must(
      await getConversationDetail(db, orgId, conversationId),
      'conversation detail',
    );
    expect(detail.assignedTo).toBeNull();
  });

  it('writes one unassigned line to the activity log (CK-6, W-42)', async () => {
    await assign(db, {
      organizationId: orgId,
      conversationId,
      assignedToId: wrenId,
      userId: wrenId,
    });
    await unassign(db, { organizationId: orgId, conversationId, userId: wrenId });
    const log = await listActivity(db, orgId, conversationId);
    expect(log).toHaveLength(2);
    expect(log[0]).toMatchObject({
      action: 'unassigned',
      actorType: 'user',
      actorUserId: wrenId,
    });
  });

  it("refuses another workspace's conversation for unassign", async () => {
    const outcome = await unassign(db, {
      organizationId: otherOrgId,
      conversationId,
      userId: wrenId,
    });
    expect(outcome).toBe('not_found');
  });
});
