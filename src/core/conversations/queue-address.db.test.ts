import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { eq } from 'drizzle-orm';

import { queueAddressForConversation } from './actions';
import { conversation, customer, organization, pigeonhole } from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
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

/**
 * CK-1's server half: an action's follow-up address is read from the rows —
 * the conversation's hole as it is now — so a stale tab lands on the
 * current address instead of re-rendering its own (404ing) route.
 */
describe('queueAddressForConversation (CK-1)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let otherHoleId: string;
  let conversationId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = must(orgs[0], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, name: 'How-to', nameKey: 'how-to' }),
        buildPigeonhole({ organizationId: orgId, name: 'Billing', nameKey: 'billing' }),
      ])
      .returning();
    holeId = must(holes[0], 'how-to hole').id;
    otherHoleId = must(holes[1], 'billing hole').id;
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId: customers[0]!.id,
        }),
      )
      .returning();
    conversationId = must(rows[0], 'conversation').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  it('reads the current hole from the row, hyphenated', async () => {
    const address = await queueAddressForConversation(db, orgId, conversationId);
    expect(address).toBe(`/inbox/how-to/${conversationId}`);
  });

  it('follows the conversation after it moves to another hole', async () => {
    await db
      .update(conversation)
      .set({ pigeonholeId: otherHoleId })
      .where(eq(conversation.id, conversationId));
    const address = await queueAddressForConversation(db, orgId, conversationId);
    expect(address).toBe(`/inbox/billing/${conversationId}`);
  });

  it('hyphenates a legacy underscore nameKey in a pre-canonicalization row', async () => {
    await db.update(pigeonhole).set({ nameKey: 'needs_a_human' }).where(eq(pigeonhole.id, holeId));
    const address = await queueAddressForConversation(db, orgId, conversationId);
    expect(address).toBe(`/inbox/needs-a-human/${conversationId}`);
  });

  it('answers null for a conversation that does not exist in the workspace', async () => {
    const address = await queueAddressForConversation(db, orgId, 'no-such-conversation');
    expect(address).toBeNull();
  });
});
