/**
 * The widget messages route's phase rule (W-1) against a real (PGlite)
 * database: the widget polls only in the person phase, so the API must
 * report 'person' whenever a person owes the thread a reply — in Needs a
 * human, taken over, or promised a person, whoever did the handing off.
 * The observed production failure: Ami sent the holding line (the hole's
 * leash was not Send), the domain read 'ami', and the widget never checked
 * again — the person's reply landed in the thread the visitor never saw.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type * as kicksModule from '@/core/jobs/kicks';

/**
 * The poll's own after() callbacks, captured so the D3 regression test can
 * run the send sweep a poll kicks — in Next the callback runs after the
 * response; the test invokes it explicitly.
 */
const afterCallbacks = vi.hoisted(() => [] as Array<() => unknown>);
vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    afterCallbacks.push(callback);
  },
}));

/**
 * The real send kick, minus the 11-second undo-window wait between its two
 * flushes: the sweeps are what the D3 test needs, not the clock.
 */
vi.mock('@/core/jobs/kicks', async (importOriginal) => {
  const actual = (await importOriginal()) as typeof kicksModule;
  return {
    ...actual,
    runSendKick: (db: Parameters<typeof actual.runSendKick>[0]) =>
      actual.runSendKick(db, { waitMs: 0 }),
  };
});

const testState: {
  db?: Awaited<ReturnType<typeof testDb>>['db'];
} = {};

vi.mock('@/db', () => ({
  getDb: () => {
    if (!testState.db) throw new Error('test database not opened');
    return testState.db;
  },
}));

import { GET } from '@/app/api/widget/messages/route';
import { sendComposerReply } from '@/core/ami/send';
import {
  buildConversation,
  buildCustomer,
  buildMember,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  chatWidgetSite,
  connector,
  conversation,
  customer,
  member,
  message,
  organization,
  pigeonhole,
  subscription,
  user,
} from '@/db/schema';

const widgetKey = 'wk-test-phase';

function poll(conversationId: string, token = 'visitor-token-1'): Request {
  const params = new URLSearchParams({ key: widgetKey, conversationId, visitorToken: token });
  return new Request(`https://trypigeon.app/api/widget/messages?${params}`);
}

describe('the widget API phase rule (W-1, PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let imaniId: string;
  let sendHoleId: string;
  let heldHoleId: string;
  const token = 'visitor-token-1';

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    testState.db = db;
    afterCallbacks.length = 0;

    const orgRows = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Trypigeon' }))
      .returning();
    orgId = orgRows[0]!.id;

    const imaniRows = await db
      .insert(user)
      .values(buildUser({ name: 'Imani Okoro' }))
      .returning();
    imaniId = imaniRows[0]!.id;

    await db.insert(member).values(buildMember({ organizationId: orgId, userId: imaniId }));

    const holeRows = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: orgId,
          name: 'How-to',
          nameKey: 'how-to',
          autonomy: 'send',
          sortOrder: 0,
        }),
        buildPigeonhole({
          organizationId: orgId,
          name: 'Billing',
          nameKey: 'billing',
          autonomy: 'draft_only',
          sortOrder: 1,
        }),
      ])
      .returning();
    sendHoleId = holeRows.find((hole) => hole.nameKey === 'how-to')!.id;
    heldHoleId = holeRows.find((hole) => hole.nameKey === 'billing')!.id;

    const connectorRows = await db
      .insert(connector)
      .values({
        id: `cnx-widget-${orgId.slice(0, 8)}`,
        organizationId: orgId,
        kind: 'chat_widget',
        state: 'connected',
        widgetKey,
      })
      .returning();
    await db.insert(chatWidgetSite).values({
      id: randomUUID(),
      organizationId: orgId,
      connectorId: connectorRows[0]!.id,
      origin: 'https://trypigeon.example',
    });
  });

  afterAll(async () => {
    await client?.close();
  });

  /** A thread where Ami promised a person: a visitor message and Ami's
   *  holding line, on a hole whose leash is not Send (W-28). */
  async function seedPromisedThread(): Promise<string> {
    const customerRows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    const conversationRows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: heldHoleId,
          customerId: customerRows[0]!.id,
          status: 'needs_you',
          visitorToken: token,
        }),
      )
      .returning();
    const conversationId = conversationRows[0]!.id;
    await db.insert(message).values([
      buildMessage({
        organizationId: orgId,
        conversationId,
        direction: 'incoming',
        channel: 'chat',
        body: 'I need to change my plan',
        createdAt: new Date('2026-12-09T10:00:00Z'),
      }),
      buildMessage({
        organizationId: orgId,
        conversationId,
        direction: 'outgoing',
        channel: 'chat',
        sentByType: 'ami',
        body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
        createdAt: new Date('2026-12-09T10:00:01Z'),
      }),
    ]);
    return conversationId;
  }

  /** The person's reply lands through the shared conversation domain — the
   *  visitor takes no action; the next poll must carry it. */
  async function personReplies(conversationId: string): Promise<void> {
    await db.insert(message).values(
      buildMessage({
        organizationId: orgId,
        conversationId,
        direction: 'outgoing',
        channel: 'chat',
        sentByType: 'user',
        sentByUserId: imaniId,
        body: 'Hi, Imani here — I can change your plan today.',
        createdAt: new Date('2026-12-09T10:05:00Z'),
      }),
    );
  }

  it('reports person after Ami promised one, and the poll carries the person reply (W-1)', async () => {
    const conversationId = await seedPromisedThread();

    // Ami's holding line went out on a hole below Send: a person owes the
    // reply, so the phase is person before any person has spoken.
    const promised = await GET(poll(conversationId));
    expect(promised.status).toBe(200);
    const promisedState = (await promised.json()) as { phase: string };
    expect(promisedState.phase).toBe('person');

    // The reply arrives; the poll returns it with the person phase — the
    // widget renders it with no visitor action in between.
    await personReplies(conversationId);
    const response = await GET(poll(conversationId));
    expect(response.status).toBe(200);
    const state = (await response.json()) as {
      phase: string;
      messages: Array<{ role: string; body: string }>;
    };
    expect(state.phase).toBe('person');
    expect(state.messages.at(-1)).toMatchObject({
      role: 'person',
      body: 'Hi, Imani here — I can change your plan today.',
    });
  });

  it('reports person for a Needs a human mark Ami set itself (W-34)', async () => {
    const conversationId = await seedPromisedThread();
    await db
      .update(conversation)
      .set({ pigeonholeId: sendHoleId, handoffReason: 'legal_and_security' })
      .where(eq(conversation.id, conversationId));
    const response = await GET(poll(conversationId));
    const state = (await response.json()) as { phase: string };
    expect(state.phase).toBe('person');
  });

  it('reports person once a person has taken the thread (assigned)', async () => {
    const conversationId = await seedPromisedThread();
    await db
      .update(conversation)
      .set({ pigeonholeId: sendHoleId, assignedToId: imaniId })
      .where(eq(conversation.id, conversationId));
    const response = await GET(poll(conversationId));
    const state = (await response.json()) as { phase: string };
    expect(state.phase).toBe('person');
  });

  it('reports person while the plan meter holds Ami (W-67)', async () => {
    const conversationId = await seedPromisedThread();
    await db
      .update(conversation)
      .set({ pigeonholeId: sendHoleId })
      .where(eq(conversation.id, conversationId));
    // The meter holds Ami at the Fledgling limit (W-67): 100 conversations used.
    // The row exists only after a first read materializes it.
    await GET(poll(conversationId));
    await db
      .update(subscription)
      .set({ conversationsUsed: 100 })
      .where(eq(subscription.organizationId, orgId));
    const response = await GET(poll(conversationId));
    const state = (await response.json()) as { phase: string };
    expect(state.phase).toBe('person');
  });

  it('keeps ami while Ami holds the thread and no person is owed', async () => {
    const conversationId = await seedPromisedThread();
    // A Send-hole thread Ami answered itself: nobody owes a reply yet.
    await db
      .update(conversation)
      .set({ pigeonholeId: sendHoleId })
      .where(eq(conversation.id, conversationId));
    await db
      .update(message)
      .set({ sentByType: 'ami', body: 'Here is a starting point for your reply.' })
      .where(eq(message.conversationId, conversationId));
    const response = await GET(poll(conversationId));
    const state = (await response.json()) as { phase: string };
    expect(state.phase).toBe('ami');
  });

  it('still refuses a token that does not own the thread', async () => {
    const conversationId = await seedPromisedThread();
    const response = await GET(poll(conversationId, 'someone-elses-token'));
    expect(response.status).toBe(404);
  });

  // D3 (the #289 checker walk): a person's composer reply holds through
  // the undo window as a pending send — no message row exists for the
  // poll to read until a dispatch sweep writes it, and the composer's own
  // send gives the pipeline no beat. The poll must be that beat: its kick
  // sweeps the due send, the chat reply lands as the message row, and the
  // next poll carries it — instead of the reply waiting for an unrelated
  // request or the daily catch-up (the observed ~13-minute lag).
  it('sweeps a due composer reply onto the thread the poll reads (D3)', async () => {
    const conversationId = await seedPromisedThread();
    // The reply was written a minute ago: the undo window has passed, so
    // the send is due now.
    await sendComposerReply(db, {
      organizationId: orgId,
      conversationId,
      body: 'Hi, Imani here — I can change your plan today.',
      senderId: imaniId,
      now: new Date(Date.now() - 60_000),
    });

    // The first page load honestly shows nothing: the reply is pending,
    // not sent — the widget never renders an unsent reply.
    const before = await GET(poll(conversationId));
    const beforeState = (await before.json()) as { messages: Array<{ role: string }> };
    expect(beforeState.messages.some((entry) => entry.role === 'person')).toBe(false);

    // The poll's own kick flushes the due send.
    const kick = afterCallbacks.at(-1);
    expect(kick, 'the poll must kick the send sweep (D3)').toBeDefined();
    await kick!();

    const response = await GET(poll(conversationId));
    const state = (await response.json()) as {
      messages: Array<{ role: string; body: string; senderName?: string }>;
    };
    expect(state.messages.at(-1)).toMatchObject({
      role: 'person',
      body: 'Hi, Imani here — I can change your plan today.',
      senderName: 'Imani',
    });
  });

  // The 11:20 PM retest (defect a): the person's reply reached the widget
  // unnamed while the header still read "Ami" — a person's words read as
  // Ami's. The poll must carry the sender's own first name on the reply
  // (the "Your reply to Viktor" pattern), end to end through the route.
  it('carries the person sender’s first name on their reply (retest defect a)', async () => {
    const conversationId = await seedPromisedThread();
    await personReplies(conversationId);

    const response = await GET(poll(conversationId));
    const state = (await response.json()) as {
      messages: Array<{ role: string; senderName?: string }>;
    };
    const reply = state.messages.at(-1);
    expect(reply?.role).toBe('person');
    expect(reply?.senderName).toBe('Imani');
  });

  it('carries the thread person name when a reply’s sender row is gone', async () => {
    const conversationId = await seedPromisedThread();
    await personReplies(conversationId);
    // A reply whose sender row no longer resolves (account removed) still
    // must not render bare: the Needs a human hole owner's first name rides
    // the state as the thread-level fallback the widget names the bubble
    // with. The owner lookup runs on the handed-off hole only.
    await db
      .update(message)
      .set({ sentByUserId: null })
      .where(eq(message.conversationId, conversationId));
    await db
      .update(pigeonhole)
      .set({ ownerId: imaniId, nameKey: 'needs-a-human', name: 'Needs a human' })
      .where(eq(pigeonhole.id, heldHoleId));

    const response = await GET(poll(conversationId));
    const state = (await response.json()) as {
      personName?: string;
      messages: Array<{ role: string; senderName?: string }>;
    };
    expect(state.messages.at(-1)?.senderName).toBeUndefined();
    expect(state.personName).toBe('Imani');
  });
});
