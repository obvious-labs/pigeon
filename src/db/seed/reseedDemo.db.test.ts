/**
 * The scoped reseed's acceptance tests: on one PGlite carrying TWO
 * workspaces — the seeded demo plus a stranger workspace with its own data —
 * reseedDemoWorkspace must restore the demo's exact counts and Cedric's
 * fixed verdict while leaving the stranger workspace's rows byte-identical.
 * This is the proof the production run leans on: the same function, the
 * same cascades, a second workspace watching for collateral damage.
 */
import { eq, ne } from 'drizzle-orm';
import { describe, expect, beforeAll, test } from 'vitest';

import {
  conversation,
  customer,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import {
  buildCustomer,
  buildMember,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb, type TestDb } from '@/testing/testDb';
import { reseedDemoWorkspace, DEMO_ORGANIZATION_ID } from './reseedDemo';

let harness: TestDb;

/** The stranger workspace's fingerprint: every row it owns, as JSON. */
async function strangerFingerprint(orgId: string) {
  const db = harness.db;
  const [orgs, members, convs, msgs, customers] = await Promise.all([
    db.select().from(organization).where(eq(organization.id, orgId)),
    db.select().from(member).where(eq(member.organizationId, orgId)),
    db.select().from(conversation).where(eq(conversation.organizationId, orgId)),
    db.select().from(message).where(ne(message.organizationId, DEMO_ORGANIZATION_ID)),
    db.select().from(customer).where(eq(customer.organizationId, orgId)),
  ]);
  return { orgs, members, convs, msgs, customers };
}

beforeAll(async () => {
  harness = await testDb();
  const db = harness.db;

  // The demo workspace, seeded by the real builder.
  await db.transaction(async (tx) => {
    const { seedWorkspace } = await import('./seedWorkspace');
    await seedWorkspace(tx);
  });

  // A stranger workspace with its own member, customer, conversation and
  // message — the data a scoped reseed must never touch.
  const [strangerOrg] = await db
    .insert(organization)
    .values(buildOrganization({ name: 'Stranger', slug: 'stranger' }))
    .returning();
  expect(strangerOrg).toBeDefined();
  const strangerId = strangerOrg!.id;
  const [strangerUser] = await db.insert(user).values(buildUser()).returning();
  expect(strangerUser).toBeDefined();
  await db
    .insert(member)
    .values(buildMember({ organizationId: strangerId, userId: strangerUser!.id }));
  const [strangerCustomer] = await db
    .insert(customer)
    .values(buildCustomer({ organizationId: strangerId, name: 'Stranger Customer' }))
    .returning();
  expect(strangerCustomer).toBeDefined();
  const [strangerHole] = await db
    .insert(pigeonhole)
    .values(buildPigeonhole({ organizationId: strangerId, id: 'ph-stranger' }))
    .returning();
  expect(strangerHole).toBeDefined();
  const [strangerConv] = await db
    .insert(conversation)
    .values({
      id: 'cnv-stranger-only',
      organizationId: strangerId,
      customerId: strangerCustomer!.id,
      pigeonholeId: strangerHole!.id,
      subject: 'The stranger conversation',
      status: 'needs_you',
    })
    .returning();
  expect(strangerConv).toBeDefined();
  await db.insert(message).values({
    id: 'msg-stranger-only',
    organizationId: strangerId,
    conversationId: strangerConv!.id,
    body: 'The stranger message body',
    direction: 'incoming',
    channel: 'gmail',
  });
});

describe('reseedDemoWorkspace is scoped to the demo workspace', () => {
  test('restores the demo counts and leaves the stranger workspace untouched', async () => {
    const db = harness.db;
    const strangerId = mustId(
      await db.select().from(organization).where(eq(organization.slug, 'stranger')),
    );

    // Drift the demo first: an extra conversation, an extra draft, and
    // Cedric's verdict stripped of its alternative — the pre-fix shape.
    await db.insert(customer).values(buildCustomer({ organizationId: DEMO_ORGANIZATION_ID }));
    const cedric = mustRow(
      await db.select().from(conversation).where(eq(conversation.id, 'cnv-cedric-weekend-rates')),
      'Cedric row',
    );
    await db
      .update(conversation)
      .set({ sortAlternativeId: null })
      .where(eq(conversation.id, cedric.id));
    const before = await strangerFingerprint(strangerId);

    const summary = await reseedDemoWorkspace(db);

    // The demo is back to the seed's exact shape (the seed's own totals on
    // current main: 222 conversations, 129 drafts, 212 customers).
    expect(summary.conversations).toBe(222);
    expect(summary.drafts).toBe(129);
    expect(summary.customers).toBe(212);
    const holes = await db
      .select({ id: pigeonhole.id, org: pigeonhole.organizationId })
      .from(pigeonhole)
      .where(eq(pigeonhole.organizationId, DEMO_ORGANIZATION_ID));
    expect(holes).toHaveLength(8);
    const fixed = mustRow(
      await db.select().from(conversation).where(eq(conversation.id, 'cnv-cedric-weekend-rates')),
      'Cedric row after reseed',
    );
    expect(fixed.sortAlternativeId).toBe('ph-how_to');
    expect(fixed.sortConfidence).toBe(52);

    // The stranger workspace is byte-identical.
    const after = await strangerFingerprint(strangerId);
    expect(after).toEqual(before);
  });

  test('preflight refuses when a seed user also belongs to another workspace', async () => {
    const db = harness.db;
    // Put Wren in a second workspace: the exact hazard the guard exists for.
    const [secondOrg] = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Second', slug: 'second' }))
      .returning();
    expect(secondOrg).toBeDefined();
    await db
      .insert(member)
      .values(buildMember({ organizationId: secondOrg!.id, userId: 'usr-wren' }));
    await expect(reseedDemoWorkspace(db)).rejects.toThrow(/preflight failed/);
    // Clean up so later tests (and the run order) stay honest.
    await db.delete(member).where(eq(member.organizationId, secondOrg!.id));
    await db.delete(organization).where(eq(organization.id, secondOrg!.id));
  });
});

/** Unwrap a single-row query, failing the test if the row is missing. */
function mustRow<T>(rows: T[], what: string): T {
  if (rows.length === 0) {
    throw new Error(`expected a row for ${what}`);
  }
  return rows[0]!;
}

function mustId(rows: Array<{ id: string }>): string {
  if (rows.length === 0) {
    throw new Error('expected the stranger organization row');
  }
  return rows[0]!.id;
}
