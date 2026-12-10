/**
 * The shell counts' scoping test (W-63): two workspaces share one database,
 * one carrying Bird Seed-shaped data, the other fresh. Every count the shell
 * draws must read the workspace's own rows and nothing of the other's —
 * the regression W-63's checker reproduced through the demo fallback.
 */
import { describe, expect, beforeAll, afterAll, test } from 'vitest';

import {
  amiDraft,
  connector,
  conversation,
  customer,
  flock,
  handoff,
  message,
  organization,
  pigeonhole,
} from '@/db/schema';
import {
  buildAmiDraft,
  buildConversation,
  buildCustomer,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { testDb, type TestDb } from '@/testing/testDb';
import { getShellCounts } from './counts';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

describe('shell counts are scoped to their workspace (W-63)', () => {
  let harness: TestDb;
  let busyOrgId: string;
  let freshOrgId: string;
  let now: Date;

  beforeAll(async () => {
    harness = await testDb();
    const db = harness.db;

    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    busyOrgId = must(orgs[0], 'organization').id;
    freshOrgId = must(orgs[1], 'organization').id;

    // Each workspace gets its own pigeonhole and customer, so the hole list
    // and the open counts have something of their own to read.
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: busyOrgId, name: 'Busy hole', nameKey: 'busy-hole' }),
        buildPigeonhole({ organizationId: freshOrgId, name: 'Fresh hole', nameKey: 'fresh-hole' }),
      ])
      .returning();
    const busyHoleId = must(holes[0], 'pigeonhole').id;
    const freshHoleId = must(holes[1], 'pigeonhole').id;

    const customers = await db
      .insert(customer)
      .values([
        buildCustomer({ organizationId: busyOrgId }),
        buildCustomer({ organizationId: freshOrgId }),
      ])
      .returning();
    const busyCustomerId = must(customers[0], 'customer').id;
    const freshCustomerId = must(customers[1], 'customer').id;

    now = new Date();

    // The busy workspace: two open conversations (one carrying Ami's active
    // draft, one a sent draft that must not count), one in-the-air and one
    // landed flock, two connectors with one connected, one Ami reply sent
    // today and one yesterday.
    const busyConversations = await db
      .insert(conversation)
      .values([
        buildConversation({
          organizationId: busyOrgId,
          pigeonholeId: busyHoleId,
          customerId: busyCustomerId,
          status: 'needs_you',
        }),
        buildConversation({
          organizationId: busyOrgId,
          pigeonholeId: busyHoleId,
          customerId: busyCustomerId,
          status: 'needs_you',
        }),
      ])
      .returning();
    const draftedConversation = must(busyConversations[0], 'conversation');
    const sentConversation = must(busyConversations[1], 'conversation');

    await db.insert(amiDraft).values([
      buildAmiDraft({ conversationId: draftedConversation.id, status: 'draft' }),
      buildAmiDraft({
        conversationId: sentConversation.id,
        status: 'sent',
        sentAt: now,
      }),
    ]);

    const amiMessages: (typeof message.$inferInsert)[] = [
      {
        id: 'msg-shell-ami-today',
        organizationId: busyOrgId,
        conversationId: draftedConversation.id,
        direction: 'outgoing',
        channel: 'gmail',
        body: 'Sent by Ami today.',
        sentByType: 'ami',
        createdAt: now,
      },
      {
        id: 'msg-shell-ami-yesterday',
        organizationId: busyOrgId,
        conversationId: sentConversation.id,
        direction: 'outgoing',
        channel: 'gmail',
        body: 'Sent by Ami yesterday.',
        sentByType: 'ami',
        createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      },
    ];
    await db.insert(message).values(amiMessages);

    // A-13/AL-5: a handoff's holding line is a promise of a person, not an
    // answer — it must not raise "answered alone today". The writer stamps
    // the message and the handoff with two separate new Date() calls
    // (visitor.ts fileHoldingReply), so the pairing is by the stored copy,
    // with the timestamps deliberately different here.
    const holdingConversations = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: busyOrgId,
          pigeonholeId: busyHoleId,
          customerId: busyCustomerId,
          status: 'needs_you',
        }),
      )
      .returning();
    const holdingConversation = must(holdingConversations[0], 'holding conversation');
    await db.insert(message).values({
      id: 'msg-shell-holding',
      organizationId: busyOrgId,
      conversationId: holdingConversation.id,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Of course — I have passed this to the team.',
      sentByType: 'ami',
      createdAt: now,
    });
    await db.insert(handoff).values({
      id: 'hnd-shell-holding',
      conversationId: holdingConversation.id,
      organizationId: busyOrgId,
      theRule: 'Ami promised a person would follow up; a person owes the reply.',
      theFacts: 'The subject.',
      holdingReplySentAt: new Date(now.getTime() + 250),
      holdingReplyBody: 'Of course — I have passed this to the team.',
    });

    await db.insert(flock).values([
      {
        id: 'flock-shell-in-air',
        organizationId: busyOrgId,
        title: 'Export to CSV fails on Safari',
        status: 'in_the_air',
      },
      {
        id: 'flock-shell-landed',
        organizationId: busyOrgId,
        title: 'Dark mode drops the sidebar',
        status: 'landed',
      },
    ]);

    await db.insert(connector).values([
      {
        id: 'cnx-shell-gmail',
        organizationId: busyOrgId,
        kind: 'gmail',
        state: 'connected',
      },
      {
        id: 'cnx-shell-slack',
        organizationId: busyOrgId,
        kind: 'slack',
        state: 'not_connected',
      },
    ]);

    // The fresh workspace: one open conversation of its own, nothing else.
    await db.insert(conversation).values(
      buildConversation({
        organizationId: freshOrgId,
        pigeonholeId: freshHoleId,
        customerId: freshCustomerId,
        status: 'needs_you',
      }),
    );
  });

  afterAll(async () => {
    await harness.client?.close();
  });

  test("a fresh workspace reads its own zeros, none of the other workspace's numbers", async () => {
    const counts = await getShellCounts(harness.db, freshOrgId, now);
    expect(counts).toEqual({
      inboxOpen: 1,
      holes: [
        {
          id: expect.any(String),
          name: 'Fresh hole',
          slug: 'fresh-hole',
          open: 1,
          // A fresh hole defaults to an autonomy that lets Ami draft, so
          // the sidebar's status line reads working (T5 anomaly a).
          amiMayDraft: true,
        },
      ],
      flocksInAir: 0,
      amiDrafts: 0,
      // CK-8: the sidebar's connector count is the page's denominator —
      // the six connectors every workspace can connect — not the count of
      // saved rows, so a fresh workspace reads "0 of 6" like the page does.
      connectorsConnected: 0,
      connectorsTotal: 6,
      amiAnsweredToday: 0,
      amiPaused: false,
      // The workspace holds one open conversation, so day one is over.
      firstDay: false,
    });
  });

  test('the busy workspace reads exactly its own rows', async () => {
    const counts = await getShellCounts(harness.db, busyOrgId, now);
    // Three open conversations: the drafted one, the sent one, and the
    // holding-line handoff (A-13) — the last still needs a person.
    expect(counts.inboxOpen).toBe(3);
    expect(counts.flocksInAir).toBe(1);
    expect(counts.amiDrafts).toBe(1);
    // CK-8: one saved connected row, six-connector denominator — the same
    // "1 of 6" the Connectors page shows, not "1 of 2" over the saved rows.
    expect(counts.connectorsConnected).toBe(1);
    expect(counts.connectorsTotal).toBe(6);
    // The holding line is a promise of a person, not an answer (A-13):
    // only the one real Ami send counts.
    expect(counts.amiAnsweredToday).toBe(1);
  });
});
