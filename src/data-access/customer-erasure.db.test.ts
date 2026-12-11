import { and, eq } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  activityLog,
  amiDecision,
  amiDraft,
  amiFact,
  conversation,
  conversationLoopIn,
  customer,
  flock,
  flockMember,
  handoff,
  message,
  organization,
  pigeonhole,
  securityEvent,
  user,
} from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { deleteCustomerAndConversations, listCustomerConversationIds } from './customer-erasure';
import { eraseCustomer } from '@/core/customers/erasure';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`missing ${what}`);
  return value;
}

/** The db handle the tests open, shared by the suite and its helpers. */
type TestDb = Awaited<ReturnType<typeof testDb>>['db'];

/**
 * The erasure's destructive paths over PGlite (issue #332): the cascade
 * takes every conversation child and the customer row, the other
 * workspace keeps everything, and the security event (issue #331)
 * commits inside the same transaction as the delete.
 */
describe('customer erasure data access', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let otherHoleId: string;
  let customerId: string;
  let otherCustomerId: string;
  let actorId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  async function countRows(table: PgTable): Promise<number> {
    const rows = await db.select().from(table);
    return rows.length;
  }

  /** Seed two workspaces, each with a customer holding two conversations. */
  async function seed(): Promise<{ firstId: string; secondId: string; otherId: string }> {
    await truncateAll(db);
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    const [actor] = await db.insert(user).values(buildUser()).returning();
    actorId = must(actor, 'user').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId }),
        buildPigeonhole({ organizationId: otherOrgId }),
      ])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
    otherHoleId = must(holes[1], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values([
        buildCustomer({ organizationId: orgId, name: 'Nell Abara' }),
        buildCustomer({ organizationId: otherOrgId, name: 'Nell Abara' }),
      ])
      .returning();
    customerId = must(customers[0], 'customer').id;
    otherCustomerId = must(customers[1], 'customer').id;
    const conversations = await db
      .insert(conversation)
      .values([
        buildConversation({ organizationId: orgId, pigeonholeId: holeId, customerId }),
        buildConversation({ organizationId: orgId, pigeonholeId: holeId, customerId }),
        buildConversation({
          organizationId: otherOrgId,
          pigeonholeId: otherHoleId,
          customerId: otherCustomerId,
        }),
      ])
      .returning();
    return {
      firstId: must(conversations[0], 'conversation').id,
      secondId: must(conversations[1], 'conversation').id,
      otherId: must(conversations[2], 'conversation').id,
    };
  }

  it('lists only this workspace\u2019s conversations for the customer', async () => {
    const { firstId, secondId } = await seed();
    const ids = await listCustomerConversationIds(db, orgId, customerId);
    expect(ids.sort()).toEqual([firstId, secondId].sort());
  });

  it('erases the conversations, their cascades and the customer row, and records the event', async () => {
    const { firstId, secondId, otherId } = await seed();

    // The other workspace's conversation keeps a message, so the count
    // proves the cascade stopped at the workspace line.
    // Children on both conversations, so the cascade has something to take.
    await db
      .insert(message)
      .values([
        buildMessage({ conversationId: firstId, organizationId: orgId }),
        buildMessage({ conversationId: secondId, organizationId: orgId }),
        buildMessage({ conversationId: otherId, organizationId: otherOrgId }),
      ]);
    await db
      .insert(amiDraft)
      .values({ id: randomUUID(), conversationId: firstId, body: 'a draft', senderType: 'ami' });
    const [draft] = await db.select().from(amiDraft).where(eq(amiDraft.conversationId, firstId));
    const draftId = must(draft, 'draft').id;
    await db
      .insert(amiFact)
      .values({ id: randomUUID(), draftId, source: 'stripe', text: 'a fact' });
    await db.insert(amiDecision).values({
      id: randomUUID(),
      draftId,
      autonomy: 'draft_only',
      confidence: 90,
      actedOn: 'drafted',
    });
    await db.insert(handoff).values({
      id: randomUUID(),
      conversationId: secondId,
      organizationId: orgId,
      theRule: 'the rule',
      theFacts: 'the facts',
    });
    await db.insert(conversationLoopIn).values({
      id: randomUUID(),
      conversationId: secondId,
      organizationId: orgId,
      loopedInUserId: actorId,
    });
    await db.insert(activityLog).values({
      id: randomUUID(),
      organizationId: orgId,
      conversationId: firstId,
      action: 'sorted',
      actorType: 'ami',
    });
    // A real flock row backs the membership, so the FK holds and the
    // cascade (not a missing parent) is what removes the membership.
    const [flockRow] = await db
      .insert(flock)
      .values({ id: randomUUID(), organizationId: orgId, title: 'Charged twice' })
      .returning();
    await db.insert(flockMember).values({
      id: randomUUID(),
      organizationId: orgId,
      flockId: must(flockRow, 'flock').id,
      conversationId: firstId,
    });

    const erased = await deleteCustomerAndConversations(db, {
      organizationId: orgId,
      customerId,
      audit: {
        action: 'customer_erased',
        detail:
          'Nell Abara was erased, along with 2 conversations, every draft and the record of who did what.',
        actorUserId: actorId,
      },
    });
    expect(erased).toBe(true);

    // The other workspace's conversation, customer and message survive;
    // everything this workspace held for the customer is gone.
    expect(await countRows(conversation)).toBe(1);
    expect(await countRows(customer)).toBe(1);
    expect(await countRows(message)).toBe(1);
    expect(await countRows(amiDraft)).toBe(0);
    expect(await countRows(amiFact)).toBe(0);
    expect(await countRows(amiDecision)).toBe(0);
    expect(await countRows(handoff)).toBe(0);
    expect(await countRows(conversationLoopIn)).toBe(0);
    expect(await countRows(flockMember)).toBe(0);
    expect(await countRows(activityLog)).toBe(0);

    // The security event committed with the delete (issue #331).
    const events = await db.select().from(securityEvent);
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('customer_erased');
    expect(events[0]?.detail).toBe(
      'Nell Abara was erased, along with 2 conversations, every draft and the record of who did what.',
    );
    expect(events[0]?.actorUserId).toBe(actorId);
  });

  it('refuses a foreign customer id and deletes nothing', async () => {
    await seed();
    const erased = await deleteCustomerAndConversations(db, {
      organizationId: orgId,
      customerId: otherCustomerId, // the other workspace's customer
      audit: { action: 'customer_erased', detail: 'x', actorUserId: actorId },
    });
    expect(erased).toBe(false);
    expect(await countRows(conversation)).toBe(3);
    expect(await countRows(customer)).toBe(2);
    expect(await countRows(securityEvent)).toBe(0);
  });

  it('rolls the delete back when the security event fails to record', async () => {
    const { firstId } = await seed();
    // The core path with a db whose transaction fails at the event
    // insert: the recording failure must take the deletes with it.
    const failingDb = makeRecordingFailureDb(db);
    await expect(
      eraseCustomer(failingDb, {
        organizationId: orgId,
        customerId,
        typedName: 'Nell Abara',
        actorUserId: actorId,
      }),
    ).rejects.toThrow('recording failed');
    // Nothing was deleted: the conversations and the customer survive.
    expect(await countRows(conversation)).toBe(3);
    expect(await countRows(customer)).toBe(2);
    expect(await countRows(securityEvent)).toBe(0);
    void firstId;
  });

  it('refuses a mismatched name and an absent customer through the core gate', async () => {
    await seed();
    const mismatch = await eraseCustomer(db, {
      organizationId: orgId,
      customerId,
      typedName: 'nell abara',
      actorUserId: actorId,
    });
    expect(mismatch).toEqual({ ok: false, code: 'name_mismatch' });
    const absent = await eraseCustomer(db, {
      organizationId: orgId,
      customerId: randomUUID(),
      typedName: 'Nell Abara',
      actorUserId: actorId,
    });
    expect(absent).toEqual({ ok: false, code: 'not_found' });
    expect(await countRows(conversation)).toBe(3);
    expect(await countRows(securityEvent)).toBe(0);
  });

  it('erases through the core gate and reports the conversation count', async () => {
    await seed();
    const result = await eraseCustomer(db, {
      organizationId: orgId,
      customerId,
      typedName: ' Nell Abara ', // a stray space around a paste forgives
      actorUserId: actorId,
    });
    expect(result).toEqual({ ok: true, conversationsErased: 2 });
    expect(await countRows(conversation)).toBe(1);
    expect(await countRows(customer)).toBe(1);
    const events = await db
      .select()
      .from(securityEvent)
      .where(and(eq(securityEvent.organizationId, orgId)));
    expect(events).toHaveLength(1);
    expect(events[0]?.detail).toBe(
      'Nell Abara was erased, along with 2 conversations, every draft and the record of who did what.',
    );
  });
});

/**
 * A db handle whose transactions fail at their first insert: the
 * recording-failure rollback test needs the deletes to land before the
 * event insert throws, which is the order the write runs in.
 */
function makeRecordingFailureDb(real: TestDb): TestDb {
  type Tx = Parameters<Parameters<typeof real.transaction>[0]>[0];
  const failAtInsert = (tx: Tx): Tx =>
    new Proxy(tx, {
      get(txTarget, txProp, txReceiver) {
        if (txProp === 'insert') {
          return () => {
            throw new Error('recording failed');
          };
        }
        return Reflect.get(txTarget, txProp, txReceiver);
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === 'transaction') {
        const original = Reflect.get(target, prop, receiver) as typeof real.transaction;
        return (fn: (tx: Tx) => Promise<unknown>) =>
          original.call(target, async (tx: Tx) => fn(failAtInsert(tx)));
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}
