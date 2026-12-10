/** The W-20 revision token against migrated PGlite. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { getWorkspaceRevision } from './revision';
import { recordActivity } from '@/data-access/inbox';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { conversation, customer, message, organization, pigeonhole } from '@/db/schema';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('workspace revision token (W-20)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let customerId: string;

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
      .values(buildPigeonhole({ organizationId: orgId }))
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    customerId = must(customers[0], 'customer').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedConversation(subject: string, organizationId = orgId) {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId,
          pigeonholeId: holeId,
          customerId,
          subject,
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  it('is stable while nothing changes', async () => {
    const first = await getWorkspaceRevision(db, orgId);
    const second = await getWorkspaceRevision(db, orgId);
    expect(first.token).toBe(second.token);
    expect(first.token).not.toBe('');
  });

  it('moves on a new message and on a logged action', async () => {
    const row = await seedConversation('a conversation');
    const before = (await getWorkspaceRevision(db, orgId)).token;

    await db
      .insert(message)
      .values(
        buildMessage({
          conversationId: row.id,
          organizationId: orgId,
          body: 'A new message arrives (W-20).',
        }),
      )
      .returning();
    const afterMessage = (await getWorkspaceRevision(db, orgId)).token;
    expect(afterMessage).not.toBe(before);

    await recordActivity(db, {
      organizationId: orgId,
      conversationId: row.id,
      action: 'moved',
      actorType: 'user',
    });
    const afterAction = (await getWorkspaceRevision(db, orgId)).token;
    expect(afterAction).not.toBe(afterMessage);
  });

  it('does not move when another workspace is busy', async () => {
    const before = (await getWorkspaceRevision(db, orgId)).token;

    const theirs = await seedConversation('their conversation', otherOrgId);
    await recordActivity(db, {
      organizationId: otherOrgId,
      conversationId: theirs.id,
      action: 'moved',
      actorType: 'user',
    });

    expect((await getWorkspaceRevision(db, orgId)).token).toBe(before);
  });
});
