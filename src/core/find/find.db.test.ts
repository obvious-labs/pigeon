/** Find against migrated PGlite: workspace scope, names, no matches (W-19). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { findInWorkspace, NO_MATCHES } from './find';
import { conversation, customer, message, organization, pigeonhole } from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('find (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let billingId: string;
  let nellConversationId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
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
        buildPigeonhole({ organizationId: otherOrgId, name: 'Billing', nameKey: 'billing' }),
      ])
      .returning();
    billingId = must(holes[0], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId, name: 'Nell Abara' }))
      .returning();
    const nellId = must(customers[0], 'customer').id;

    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: billingId,
          customerId: nellId,
          subject: 'I was charged twice this month',
        }),
      )
      .returning();
    nellConversationId = must(rows[0], 'conversation').id;
    await db
      .insert(message)
      .values(
        buildMessage({
          conversationId: nellConversationId,
          organizationId: orgId,
          body: 'Hi, our card was charged twice.',
        }),
      )
      .returning();
  });

  afterAll(async () => {
    await client?.close();
  });

  it('text "charged" finds Nell Abara\u2019s conversation, as a queue row', async () => {
    const results = await findInWorkspace(db, orgId, 'charged');
    expect(results.conversations.map((r) => r.id)).toEqual([nellConversationId]);
    expect(results.conversations[0]?.customerName).toBe('Nell Abara');
    expect(results.conversations[0]?.subject).toBe('I was charged twice this month');
    expect(results.conversations[0]?.messageStart).toContain('charged twice');
  });

  it('matches the customer\u2019s name and the message body too', async () => {
    expect((await findInWorkspace(db, orgId, 'Nell')).conversations).toHaveLength(1);
    expect((await findInWorkspace(db, orgId, 'card was charged')).conversations).toHaveLength(1);
  });

  it('a pigeonhole name finds the pigeonhole', async () => {
    const results = await findInWorkspace(db, orgId, 'Bill');
    expect(results.pigeonholes.map((h) => h.id)).toEqual([billingId]);
    expect(results.pigeonholes[0]?.name).toBe('Billing');
    expect(results.pigeonholes[0]?.nameKey).toBe('billing');
  });

  it('no matches: the result is empty and the copy is "No matches"', async () => {
    const results = await findInWorkspace(db, orgId, 'xyzzy nothing');
    expect(results.conversations).toEqual([]);
    expect(results.pigeonholes).toEqual([]);
    expect(NO_MATCHES).toBe('No matches');
  });

  it('never crosses workspaces', async () => {
    const otherCustomers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: otherOrgId, name: 'Nell Abara' }))
      .returning();
    await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: otherOrgId,
          pigeonholeId: billingId, // shared id across orgs, on purpose
          customerId: must(otherCustomers[0], 'other customer').id,
          subject: 'I was charged twice this month',
        }),
      )
      .returning();

    // From our workspace, only our row; the other workspace sees only its own.
    expect((await findInWorkspace(db, orgId, 'charged')).conversations).toHaveLength(1);
    expect(
      (await findInWorkspace(db, otherOrgId, 'charged')).conversations.map((r) => r.id),
    ).not.toContain(nellConversationId);
  });
});
