import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  answerConversation,
  answerUnsortedConversations,
  answerUnsortedEverywhere,
  PIGEON_DOCS_URL,
} from './answer';
import {
  createAmiDraft,
  claimDueDraftForDispatch,
  failStaleSendingDrafts,
  getConversation,
  listFactsForDraft,
  markDraftSent,
} from '@/data-access/inbox';
import { updateSubscription } from '@/data-access/billing';
import {
  approveDraftForSend,
  dispatchDraft,
  dispatchDueDrafts,
  editDraftBody,
  retryFailedDraft,
  sendComposerReply,
  sendDraftAsPerson,
  takeOverDraft,
  undoDraftWithinWindow,
} from './send';
import { getLatestDraftForConversation, markDraftSendFailed } from '@/data-access/inbox';
import { createAmiDouble } from '@/emulated/ami-double';
import { AMI_COPY } from './copy';
import { listWorkspaceActivity } from '@/data-access/ami';
import { createGmailDouble } from '@/emulated/gmail-double';
import { createSlackDouble } from '@/emulated/slack-double';
import { createStripeDouble } from '@/emulated/stripe-double';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
  buildActivityLogEntry,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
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
import { and, eq, inArray } from 'drizzle-orm';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('Ami answer work (W-22..W-33, seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let userId: string;
  let customerId: string;
  let ami: ReturnType<typeof createAmiDouble>;
  let stripe: ReturnType<typeof createStripeDouble>;
  let gmail: ReturnType<typeof createGmailDouble>;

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
      .values([buildOrganization({ setupFinishedAt: new Date() })])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: orgId,
          sortOrder: 0,
          autonomy: 'ask_first',
          confidenceThreshold: 60,
        }),
        buildPigeonhole({
          organizationId: orgId,
          sortOrder: 1,
          name: 'How-to',
          nameKey: 'how-to',
        }),
      ])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
    const customers = await db
      .insert(customer)
      .values([buildCustomer({ organizationId: orgId })])
      .returning();
    customerId = must(customers[0], 'customer').id;

    ami = createAmiDouble({
      sorting: { pigeonholeId: holeId, confidence: 95 },
      facts: [
        {
          provider: 'stripe',
          summary: 'Stripe shows two charges of $58.00 on November 3.',
        },
      ],
    });
    stripe = createStripeDouble({
      customers: [
        {
          customerId,
          charges: [
            { id: 'ch-first', amountUsd: 58, status: 'succeeded' },
            { id: 'ch-duplicate', amountUsd: 58, status: 'succeeded' },
          ],
          subscriptions: [],
          invoices: [],
        },
      ],
    });
    gmail = createGmailDouble();
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedConversation(overrides: Parameters<typeof buildConversation>[0] = {}) {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          ...overrides,
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  async function seedIncomingGmailMessage(conversationId: string) {
    const rows = await db
      .insert(message)
      .values([
        buildMessage({
          organizationId: orgId,
          conversationId,
          channel: 'gmail',
          externalThreadId: 'thread-dark-mode',
        }),
      ])
      .returning();
    return must(rows[0], 'message');
  }

  async function seedIncomingSlackMessage(conversationId: string) {
    const rows = await db
      .insert(message)
      .values([
        buildMessage({
          organizationId: orgId,
          conversationId,
          channel: 'slack',
          externalThreadId: '1779000000.100100',
          externalChannelId: 'C-shared-support',
        }),
      ])
      .returning();
    return must(rows[0], 'message');
  }

  it('sorts, checks facts and drafts under Ask first (W-22, W-28)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    await seedIncomingGmailMessage(conv.id);
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    const draft = (await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id)))[0];
    const reread = must(draft, 'draft');
    expect(reread.body).toBe('Here is a starting point for your reply.');
    expect(reread.status).toBe('draft');
    expect(reread.senderType).toBe('ami');

    // W-22: the looked-up fact is stored on the draft, linked to its source.
    const facts = await listFactsForDraft(db, { organizationId: orgId, draftId: reread.id });
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({
      source: 'stripe',
      text: 'Stripe shows two charges of $58.00 on November 3.',
    });
  });

  it('a draft drawing on the product-help paragraph records it as a Pigeon docs fact (the Dec 10 tracing rule)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    await seedIncomingGmailMessage(conv.id);
    // The gateway adapter reports the steps its hard-coded paragraph put
    // in the draft (usedProductHelpSteps); a stub model stands in for it
    // here — the adapter's own detection is pinned in gateway.test.ts.
    const productHelpOutcome = {
      text: 'Open Connectors in the sidebar, pick the connector, sign in and approve.',
      productHelpSteps: [
        'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
      ],
    };
    const stub = {
      ...ami,
      draft: async () => productHelpOutcome,
    };
    const result = await answerConversation(db, stub, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    const draft = (await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id)))[0];
    const facts = await listFactsForDraft(db, {
      organizationId: orgId,
      draftId: must(draft, 'draft').id,
    });
    // The double's scripted Stripe fact rides along; the product-help step
    // is recorded beside it as its own fact.
    expect(facts).toHaveLength(2);
    expect(facts[1]).toMatchObject({
      source: 'pigeon-docs',
      text: 'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
      sourceUrl: PIGEON_DOCS_URL,
    });
  });

  it('does not draft below the confidence floor (W-30)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    ami.setSorting({ pigeonholeId: holeId, confidence: 59 });
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'no_draft' });
    expect(await db.select().from(amiDraft)).toHaveLength(0);
  });

  it('pauses at the Fledgling limit — no sort, no draft (W-67)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    await seedIncomingGmailMessage(conv.id);
    await updateSubscription(db, orgId, { conversationsUsed: 101 });
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'paused' });
    expect(await db.select().from(amiDraft)).toHaveLength(0);
    // The conversation is left unsorted for the catch-up path to pick up
    // when the count resets or the workspace moves to Flock.
    const reread = await getConversation(db, orgId, conv.id);
    expect(reread?.sortConfidence).toBeNull();
  });

  it('sends alone at Send autonomy and not at all at Never Ami (W-28, W-29)', async () => {
    await db.update(pigeonhole).set({ autonomy: 'send' }).where(eq(pigeonhole.id, holeId));
    const sendConv = await seedConversation({ sortConfidence: null, subject: 'Send alone case' });
    await seedIncomingGmailMessage(sendConv.id);
    const alone = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: sendConv.id,
    });
    expect(alone).toEqual({ ok: true, outcome: 'sent_alone' });
    const sent = await dispatchDueDrafts(db, { stripe, gmail });
    expect(sent.sent).toBe(1);
    const thread = await db.select().from(message).where(eq(message.conversationId, sendConv.id));
    const outgoing = thread.find((row) => row.sentByType === 'ami');
    expect(outgoing?.body).toBe('Here is a starting point for your reply.');

    // Never Ami: no draft, no send — whatever the confidence (W-29).
    await db.update(pigeonhole).set({ autonomy: 'never' }).where(eq(pigeonhole.id, holeId));
    const neverConv = await seedConversation({ sortConfidence: null, subject: 'Never Ami case' });
    const refused = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: neverConv.id,
    });
    expect(refused).toEqual({ ok: true, outcome: 'skipped' });
    expect(
      await db.select().from(amiDraft).where(eq(amiDraft.conversationId, neverConv.id)),
    ).toHaveLength(0);
  });

  it('a handoff conversation is never drafted (W-29)', async () => {
    const conv = await seedConversation({
      sortConfidence: null,
      handoffReason: 'contract_question',
    });
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'skipped' });
  });

  it('sorts, looks up and drafts from the full thread, not the subject alone (A-4, W-7)', async () => {
    const conv = await seedConversation({
      sortConfidence: null,
      subject: 'Pricing question',
    });
    // The body carries the actual question — the subject alone never did.
    await seedIncomingGmailMessage(conv.id);
    await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });

    // The sort request read the subject AND the customer's words, labeled.
    const sortText = must(ami.lastSortText(), 'sort text');
    expect(sortText).toContain('Pricing question');
    expect(sortText).toContain('Customer: Hi, I was charged twice this month.');

    // The draft request read the same transcript, so the draft answers
    // what was asked, not what the subject guessed.
    const draftText = must(ami.lastDraftText(), 'draft text');
    expect(draftText).toContain('Pricing question');
    expect(draftText).toContain('Customer: Hi, I was charged twice this month.');

    // The lookup query carried the thread too (A-4).
    expect(ami.lastLookupQuery()).toContain('Customer: Hi, I was charged twice this month.');
  });

  it("a person's earlier answer stays answered: the draft grounds on the newest open question (AMI-2, PR #285 retest)", async () => {
    const conv = await seedConversation({
      sortConfidence: null,
      subject: 'Snooze and rename',
    });
    // The retest's thread shape: the customer asked about snoozing, Imani
    // answered, and the customer asked something new. Explicit createdAt
    // values because listMessages orders by them.
    await db.insert(message).values([
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        channel: 'gmail',
        body: 'Can I snooze a conversation?',
        createdAt: new Date('2026-12-10T10:00:00Z'),
      }),
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        direction: 'outgoing',
        channel: 'gmail',
        body: 'You can snooze from the row menu.',
        sentByType: 'user',
        createdAt: new Date('2026-12-10T10:05:00Z'),
      }),
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        channel: 'gmail',
        body: 'Got it. How do I rename a pigeonhole?',
        createdAt: new Date('2026-12-10T10:10:00Z'),
      }),
    ]);
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
      // Injected clock after the last seeded message: without it the real
      // wall clock decides message ordering, so the test flips when the
      // day crosses the fixed seeds (AMI-2 CI red after 10:05Z Dec 10).
      now: new Date('2026-12-10T10:15:00Z'),
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    // The full thread is still the grounding (W-7): the person's answer
    // rides along as context.
    const draftText = must(ami.lastDraftText(), 'draft text');
    expect(draftText).toContain('Support person: You can snooze from the row menu.');

    // But the assignment is only the newest unanswered message — the snooze
    // question Imani already answered is not asked again.
    expect(ami.lastOpenQuestion()).toBe('Got it. How do I rename a pigeonhole?');
  });

  it('every customer question answered means the draft carries no open question (AMI-2)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    await db.insert(message).values([
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        channel: 'gmail',
        body: 'Hi, I was charged twice this month.',
        // Explicit clock-relative seeds: the incoming question, then the
        // person's answer after it, then an injected now that reads both —
        // fixed wall-clock times alone made pass/fail flip when the real
        // day crossed them (AMI-2 CI red after 10:05Z Dec 10).
        createdAt: new Date('2026-12-10T10:00:00Z'),
      }),
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        direction: 'outgoing',
        channel: 'gmail',
        body: 'Refunded the duplicate.',
        sentByType: 'user',
        createdAt: new Date('2026-12-10T10:05:00Z'),
      }),
    ]);
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
      now: new Date('2026-12-10T10:10:00Z'),
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });
    expect(ami.lastOpenQuestion()).toBeUndefined();
  });

  it('Ask Ami drafts into the composer and never sends alone (A-10, W-37)', async () => {
    // A Send-autonomy hole: on arrival Ami sends alone here (covered
    // above); the person's Ask Ami press must only fill the composer.
    const sendHoles = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: orgId,
          name: 'Instant answers',
          nameKey: 'instant-answers',
          autonomy: 'send',
          sortOrder: 2,
        }),
      ])
      .returning();
    const sendHoleId = must(sendHoles[0], 'send hole').id;
    const conv = await seedConversation({ pigeonholeId: sendHoleId, sortConfidence: null });
    await seedIncomingGmailMessage(conv.id);

    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
      mode: 'ask',
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    // A plain draft: not marked send-alone, nothing in the thread.
    const drafts = await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id));
    expect(drafts).toHaveLength(1);
    expect(must(drafts[0], 'draft').status).toBe('draft');
    const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
    expect(thread.some((row) => row.sentByType === 'ami')).toBe(false);
  });

  it('Ask Ami never re-sorts the conversation', async () => {
    // Arrival put the conversation in How-to at 95%. The double's sort
    // would answer Billing at 95 if the ask ran one — so a pigeonholeId
    // that moved, or a sort call at all, is the defect. (The production
    // report: 95% became 78% under the person's own button press.)
    const holes = await db.select().from(pigeonhole).where(eq(pigeonhole.organizationId, orgId));
    const howTo = must(
      holes.find((hole) => hole.nameKey === 'how-to'),
      'how-to hole',
    );
    const conv = await seedConversation({ pigeonholeId: howTo.id, sortConfidence: 95 });
    await seedIncomingGmailMessage(conv.id);

    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
      mode: 'ask',
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    // No sort call ran at all, so the stored verdict stands.
    expect(ami.sortCallCount()).toBe(0);
    const reread = await getConversation(db, orgId, conv.id);
    expect(must(reread, 'conversation').pigeonholeId).toBe(howTo.id);
    expect(must(reread, 'conversation').sortConfidence).toBe(95);

    // And no "Sorted into ..." line appears in the log either — an ask
    // drafts, it does not re-file the conversation.
    const feed = await listWorkspaceActivity(db, orgId);
    expect(
      feed.filter((row) => row.entry.conversationId === conv.id && row.entry.action === 'sorted'),
    ).toHaveLength(0);
  });

  it('the sort line names the destination hole, never its raw id (#281)', async () => {
    // The 11:20 PM retest: a sort line's detail read "Sorted into
    // c658899f-…, 95% sure." — a UUID where the summary headline says the
    // hole's name. The pipeline resolves the name from the workspace's own
    // rows before the sort commits.
    const conv = await seedConversation({ sortConfidence: null });
    await seedIncomingGmailMessage(conv.id);
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    const feed = await listWorkspaceActivity(db, orgId);
    const sorted = feed.find(
      (row) => row.entry.conversationId === conv.id && row.entry.action === 'sorted',
    );
    expect(sorted?.entry.detail).toBe('Sorted into Billing, 95% sure.');
    expect(sorted?.entry.detail).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('Ask Ami on a handoff drafts from the thread the person already answered (W-7)', async () => {
    const conv = await seedConversation({
      sortConfidence: 95,
      handoffReason: 'contract_question',
    });
    // The person already replied in the thread — the production bug had
    // Ami promise a follow-up the team had already given.
    await db.insert(message).values([
      buildMessage({
        organizationId: orgId,
        conversationId: conv.id,
        direction: 'outgoing',
        sentByType: 'user',
        sentByUserId: userId,
        channel: 'gmail',
        body: 'Wren here — the duplicate charge is already refunded.',
      }),
    ]);

    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
      mode: 'ask',
    });
    expect(result).toEqual({ ok: true, outcome: 'drafted' });

    // The draft saw the person's reply, so its starting point builds on it.
    const draftText = must(ami.lastDraftText(), 'draft text');
    expect(draftText).toContain(
      'Support person: Wren here — the duplicate charge is already refunded.',
    );
  });

  it('a model fault leaves the conversation unsorted and the cron catches up (W-33)', async () => {
    const conv = await seedConversation({ sortConfidence: null });
    ami.switches.failWith('down');
    const down = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(down).toEqual({ ok: false, reason: 'model_down' });
    const still = await db.select().from(conversation).where(eq(conversation.id, conv.id));
    expect(must(still[0], 'conversation').sortConfidence).toBeNull();

    ami.switches.reset();
    const caught = await answerUnsortedConversations(db, ami, orgId);
    expect(caught.failed).toBe(0);
    const sorted = await db.select().from(conversation).where(eq(conversation.id, conv.id));
    expect(must(sorted[0], 'conversation').sortConfidence).toBe(95);
  });

  it('the catch-up sweep sorts every waiting workspace once the model is back (W-33 wiring)', async () => {
    // A second, independent workspace whose Ami is down at the same time —
    // the cron sweeps both without a person touching either.
    const otherOrgs = await db
      .insert(organization)
      .values([buildOrganization({ setupFinishedAt: new Date() })])
      .returning();
    const otherOrgId = must(otherOrgs[0], 'organization').id;
    const otherHoles = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: otherOrgId,
          sortOrder: 0,
          autonomy: 'ask_first',
          confidenceThreshold: 60,
        }),
      ])
      .returning();
    const otherHoleId = must(otherHoles[0], 'pigeonhole').id;
    const otherCustomers = await db
      .insert(customer)
      .values([buildCustomer({ organizationId: otherOrgId })])
      .returning();
    const otherCustomerId = must(otherCustomers[0], 'customer').id;

    const conv = await seedConversation({ sortConfidence: null });
    const otherConvRows = await db
      .insert(conversation)
      .values([
        buildConversation({
          organizationId: otherOrgId,
          pigeonholeId: otherHoleId,
          customerId: otherCustomerId,
          sortConfidence: null,
        }),
      ])
      .returning();
    const otherConv = must(otherConvRows[0], 'conversation');

    // The fault is armed (the model is down); the message landed and stays unsorted.
    ami.switches.failWith('down');
    const down = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: conv.id,
    });
    expect(down).toEqual({ ok: false, reason: 'model_down' });

    // The model is back; the cron's sweep runs without a person touching
    // anything, builds one model per workspace, and sorts both.
    ami.switches.reset();
    const builtFor: string[] = [];
    const caught = await answerUnsortedEverywhere(db, async (organizationId) => {
      builtFor.push(organizationId);
      return ami;
    });
    expect(caught.workspaces).toBe(2);
    expect(caught.sorted).toBe(2);
    expect(caught.failed).toBe(0);
    expect(builtFor.sort()).toEqual([orgId, otherOrgId].sort());
    const reloaded = await db
      .select()
      .from(conversation)
      .where(inArray(conversation.id, [conv.id, otherConv.id]));
    expect(reloaded.map((row) => row.sortConfidence)).toEqual([95, 95]);
  });

  it('the catch-up sweep retries a sorted conversation whose draft leg failed (W-33)', async () => {
    // The production finding (2026-12-10): a transient gateway fault after
    // the sort commits left the conversation sorted and draftless — the row
    // has a sortConfidence, so the sweep's unsorted listing never saw it
    // again and the lost draft was silent and permanent. The sweep must
    // re-run the pipeline over the sorted-but-undrafted conversation.
    const conv = await seedConversation({ sortConfidence: 95 });
    await seedIncomingGmailMessage(conv.id);
    const before = await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id));
    expect(before).toHaveLength(0);

    const caught = await answerUnsortedConversations(db, ami, orgId);
    expect(caught.failed).toBe(0);
    const drafted = await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id));
    expect(drafted).toHaveLength(1);
  });

  it('the catch-up sweep leaves a draftless conversation a person has taken over (A-5)', async () => {
    // The retry candidates are still guarded by the pipeline: a taken-over
    // conversation stands down even when it never got a draft.
    const conv = await seedConversation({ sortConfidence: 95, amiTakenOverAt: new Date() });
    await seedIncomingGmailMessage(conv.id);

    const caught = await answerUnsortedConversations(db, ami, orgId);
    expect(caught.failed).toBe(0);
    const drafted = await db.select().from(amiDraft).where(eq(amiDraft.conversationId, conv.id));
    expect(drafted).toHaveLength(0);
  });

  describe('send path (W-23..W-27, W-31, W-32)', () => {
    it('one workspace’s broken token fails its own draft; the sweep continues (A-6)', async () => {
      // Two workspaces, both with a due pending-send draft. The first
      // workspace's Gmail token is broken — the refresh throws OUTSIDE the
      // old per-draft guard (connectors.ts:97), which is what took down
      // the whole sweep and every conversation page.
      const brokenOrgs = await db
        .insert(organization)
        .values([buildOrganization({ setupFinishedAt: new Date() })])
        .returning();
      const brokenOrgId = must(brokenOrgs[0], 'broken workspace').id;
      const brokenHoles = await db
        .insert(pigeonhole)
        .values([
          buildPigeonhole({
            organizationId: brokenOrgId,
            sortOrder: 0,
            // The schema default is draft_only, which now refuses the
            // approve below — this test exercises dispatch isolation, so
            // the hole asks first like the healthy workspace's.
            autonomy: 'ask_first',
          }),
        ])
        .returning();
      const brokenHoleId = must(brokenHoles[0], 'broken hole').id;
      const brokenCustomers = await db
        .insert(customer)
        .values([buildCustomer({ organizationId: brokenOrgId })])
        .returning();
      const brokenCustomerId = must(brokenCustomers[0], 'broken customer').id;

      const healthy = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(healthy.id);
      const healthyDraft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: healthy.id,
        body: 'The healthy workspace’s reply.',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: healthyDraft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      const brokenConvRows = await db
        .insert(conversation)
        .values([
          buildConversation({
            organizationId: brokenOrgId,
            pigeonholeId: brokenHoleId,
            customerId: brokenCustomerId,
            sortConfidence: null,
            subject: 'The broken workspace question',
          }),
        ])
        .returning();
      const brokenConv = must(brokenConvRows[0], 'broken conversation');
      await db.insert(message).values([
        buildMessage({
          organizationId: brokenOrgId,
          conversationId: brokenConv.id,
          channel: 'gmail',
          externalThreadId: 'thread-broken-org',
        }),
      ]);
      const brokenDraft = await createAmiDraft(db, {
        organizationId: brokenOrgId,
        conversationId: brokenConv.id,
        body: 'The broken workspace’s reply.',
      });
      await approveDraftForSend(db, {
        organizationId: brokenOrgId,
        draftId: brokenDraft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      // The connectors provider throws when it builds the broken
      // workspace's Gmail connector — the token refresh that used to
      // escape the sweep. The healthy workspace's provider succeeds.
      const result = await dispatchDueDrafts(
        db,
        async (_db, organizationId) => {
          if (organizationId === brokenOrgId) {
            throw new Error('Google refused the refresh token');
          }
          return { stripe, gmail };
        },
        new Date('2026-12-09T10:00:11.000Z'),
      );

      // The broken token isolates to its own draft: counted failed, the
      // sweep moved on, and the healthy workspace's send went out.
      expect(result.sent).toBe(1);
      const healthyRead = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, healthyDraft.id)).limit(1)
      )[0];
      expect(must(healthyRead, 'healthy draft').status).toBe('sent');
      const brokenRead = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, brokenDraft.id)).limit(1)
      )[0];
      expect(must(brokenRead, 'broken draft').status).toBe('pending_send');
    });

    it('refuses an Ami send under Draft only; a person draft still approves', async () => {
      // Draft only promises the person makes the send: the approve tap on
      // Ami's draft is refused with draft_only, and nothing moves toward
      // pending_send. A person's own reply draft is their send — it
      // approves as before.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, holeId));

      const amiDraftRow = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami’s draft under Draft only.',
      });
      const refused = await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: amiDraftRow.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      expect(refused).toBe('draft_only');
      const refusedRead = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, amiDraftRow.id)).limit(1)
      )[0];
      expect(must(refusedRead, 'refused draft').status).toBe('draft');

      // A person's own draft in the same Draft only hole is their send.
      const personDraftRow = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'The person’s own reply.',
        senderType: 'user',
      });
      const approved = await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: personDraftRow.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:01.000Z'),
      });
      expect(approved).toBe('pending');
    });

    it('sends an Ami draft as the person under Draft only, and sets the original aside (Dec 10 live bug)', async () => {
      // The live finding: Draft only dropped the Approve button and left no
      // send path at all. W-28 promises the person sends it AS THEMSELVES —
      // the draft is adopted as a person draft and goes out under their name.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, holeId));

      const amiDraftRow = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami’s words, the person’s send.',
      });
      const outcome = await sendDraftAsPerson(db, {
        organizationId: orgId,
        draftId: amiDraftRow.id,
        senderId: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      expect(outcome).toBe('pending');

      // Ami's original row is set aside — exactly one active draft (W-27).
      const originalRead = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, amiDraftRow.id)).limit(1)
      )[0];
      expect(must(originalRead, 'original draft').status).toBe('set_aside');

      // The adopted draft dispatches under the person's name.
      const adopted = await getLatestDraftForConversation(db, orgId, conv.id);
      expect(must(adopted, 'adopted draft').senderType).toBe('user');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: must(adopted, 'adopted draft').id,
            now: new Date('2026-12-09T10:00:11.000Z'),
          },
        ),
      ).toBe('sent');
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      const outgoing = thread.find((row) => row.direction === 'outgoing');
      expect(outgoing?.body).toBe('Ami’s words, the person’s send.');
      expect(outgoing?.sentByType).toBe('user');
      expect(outgoing?.sentByUserId).toBe(userId);
    });

    it('refuses Try again on a failed Ami draft under Draft only (the same door)', async () => {
      // Try again re-enters the send path as Ami — the same promise
      // the approve tap carries. The refusal leaves the draft failed, so
      // the person's own send stays the way out.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, holeId));

      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami’s failed draft under Draft only.',
      });
      // Roll the draft to the failed state the way a refused dispatch does.
      await db.update(amiDraft).set({ status: 'sending' }).where(eq(amiDraft.id, draft.id));
      await markDraftSendFailed(db, { draftId: draft.id, failureMessage: 'Gmail refused it.' });

      expect(
        await retryFailedDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:00.000Z'),
        }),
      ).toBe('draft_only');
      const reread = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)).limit(1)
      )[0];
      expect(must(reread, 'failed draft').status).toBe('failed');
    });

    it('a reply to an empty Talk-to-a-person handoff dispatches on chat (A-12, C-8)', async () => {
      // visitor.ts creates the conversation before the visitor writes
      // anything, so the thread holds no incoming message. The old
      // gmail-default route refused the approved reply with "No Gmail
      // thread to reply in."; the reply must go out on the chat channel —
      // the message row the widget polls for — with no Gmail call at all.
      const conv = await seedConversation({ sortConfidence: null });
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'A person will pick this up shortly.',
      });
      expect(
        await approveDraftForSend(db, {
          organizationId: orgId,
          draftId: draft.id,
          approvedById: userId,
          refundApproved: false,
          now: new Date('2026-12-09T10:00:00.000Z'),
        }),
      ).toBe('pending');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          { organizationId: orgId, draftId: draft.id, now: new Date('2026-12-09T10:00:11.000Z') },
        ),
      ).toBe('sent');
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      const replies = thread.filter((row) => row.direction === 'outgoing');
      expect(replies).toHaveLength(1);
      expect(replies[0]?.channel).toBe('chat');
      expect(replies[0]?.body).toBe('A person will pick this up shortly.');
      // No Gmail thread was involved: the double saw no send.
      expect(gmail.outbox).toHaveLength(0);
    });

    it('a pause after approval stops the queued send at dispatch (A-14, W-43)', async () => {
      // The person approves inside the undo window, then pauses Ami before
      // the window closes. The dispatch re-reads the pause — it cannot
      // trust approve time — and the draft rolls to failed with the
      // person's own words instead of going out behind the pause.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Approved, then paused.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      await db
        .update(organization)
        .set({ amiPausedAt: new Date('2026-12-09T10:00:05.000Z') })
        .where(eq(organization.id, orgId));

      const outcome = await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('failed');
      const reread = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)).limit(1)
      )[0];
      expect(must(reread, 'draft').status).toBe('failed');
      expect(must(reread, 'draft').failureMessage).toBe(AMI_COPY.pausedSendFailure);
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      expect(thread.some((row) => row.direction === 'outgoing')).toBe(false);
      expect(stripe.refunds).toHaveLength(0);
    });

    it('approves into the undo window, dispatches once with the refund, and undo is refused after', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Refunding the duplicate now.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      const approved = await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: true,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      expect(approved).toBe('pending');

      // Inside the window the dispatch is not due.
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:00:05.000Z'),
          },
        ),
      ).toBe('not_due');

      // Past the window it goes out exactly once, with the refund.
      const dispatch = await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(dispatch).toBe('sent');
      expect(gmail.outbox).toHaveLength(1);
      expect(stripe.refunds).toHaveLength(1);
      expect(stripe.refunds[0]).toMatchObject({ chargeId: 'ch-duplicate', amountUsd: 58 });

      // A second dispatch cannot send twice (W-31's send-once lock).
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:00:20.000Z'),
          },
        ),
      ).toBe('gone');
      expect(gmail.outbox).toHaveLength(1);

      // After the window the undo is refused (W-25).
      expect(
        await undoDraftWithinWindow(db, {
          organizationId: orgId,
          draftId: draft.id,
          undoneById: userId,
        }),
      ).toBe('too_late');
    });

    it('sends the reply to the customer with the conversation subject through the connected thread (W-39)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'The reply a person wrote.',
        senderType: 'user',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      const outcome = await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('sent');
      expect(gmail.outbox).toHaveLength(1);
      expect(gmail.outbox[0]).toMatchObject({
        threadId: 'thread-dark-mode',
        to: must(
          (await db.select().from(customer).where(eq(customer.id, customerId)))[0],
          'customer',
        ).email,
        subject: `Re: ${conv.subject}`,
        text: 'The reply a person wrote.',
      });
      // The sent message names who sent it (W-39: never parked as Ami's).
      const sent = await db
        .select()
        .from(message)
        .where(and(eq(message.conversationId, conv.id), eq(message.direction, 'outgoing')));
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ sentByType: 'user', sentByUserId: userId });
    });

    it('undoes inside the window: the draft is back as it was, nothing sent (W-25)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Refunding the duplicate now.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: true,
        // The undo window (10s, copy.ts) is checked against the real clock
        // inside undoDraftSend; approving at a frozen past instant makes the
        // undo permanently too_late once that instant is 10s behind us.
        now: new Date(),
      });
      const undone = await undoDraftWithinWindow(db, {
        organizationId: orgId,
        draftId: draft.id,
        undoneById: userId,
      });
      expect(undone).toBe('undone');
      expect(gmail.outbox).toHaveLength(0);
      expect(stripe.refunds).toHaveLength(0);
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)))[0];
      const row = must(reread, 'draft');
      expect(row.status).toBe('draft');
      expect(row.refundAmountCents).toBe(5800);
      expect(row.approvedById).toBeNull();
      expect(row.refundApproved).toBe(false);
    });

    it('a provider refusal leaves the thread clean and the draft failed (W-31)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'A reply Gmail will refuse.',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      gmail.switches.failWith('refused');
      const outcome = await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('failed');
      expect(gmail.outbox).toHaveLength(0);
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      expect(thread.every((row) => row.direction === 'incoming')).toBe(true);
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)))[0];
      const row = must(reread, 'draft');
      expect(row.status).toBe('failed');
      expect(row.failureMessage).toContain('refused');

      // Try again (W-31): back into the window, then out on a healthy Gmail.
      gmail.switches.reset();
      expect(
        await retryFailedDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:01:00.000Z'),
        }),
      ).toBe('pending');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:01:11.000Z'),
          },
        ),
      ).toBe('sent');
      expect(gmail.outbox).toHaveLength(1);
    });

    it('a concurrent approval cannot win twice (W-32)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'reply',
      });
      expect(
        await approveDraftForSend(db, {
          organizationId: orgId,
          draftId: draft.id,
          approvedById: userId,
          refundApproved: false,
        }),
      ).toBe('pending');
      expect(
        await approveDraftForSend(db, {
          organizationId: orgId,
          draftId: draft.id,
          approvedById: userId,
          refundApproved: false,
        }),
      ).toBe('cant_be_done');
    });

    it('an edit is what sends, and the log says who (W-26)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami, badly worded.',
      });
      expect(
        await editDraftBody(db, {
          organizationId: orgId,
          draftId: draft.id,
          body: 'Ami, but Wren-fixed.',
          editedById: userId,
        }),
      ).toBe('edited');
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(gmail.outbox[0]?.text).toBe('Ami, but Wren-fixed.');
    });

    it('a take-over sets the draft aside and the composer reply goes out under the person (W-27)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami, set aside.',
        refundAmountCents: 5800,
      });
      expect(
        await takeOverDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          takenById: userId,
        }),
      ).toBe('taken');
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)))[0];
      expect(must(reread, 'draft').status).toBe('set_aside');

      const reply = await sendComposerReply(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Handling this one myself.',
        senderId: userId,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: must(reply, 'composer draft').draftId,
            now: new Date('2026-12-09T10:00:11.000Z'),
          },
        ),
      ).toBe('sent');
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      const outgoing = thread.find((row) => row.sentByType === 'user');
      expect(outgoing?.body).toBe('Handling this one myself.');
      expect(outgoing?.sentByUserId).toBe(userId);
      expect(outgoing?.approvedByUserId).toBeNull();
      expect(stripe.refunds).toHaveLength(0);
    });

    it('a take-over works on a failed draft and writes its log line (the Dec 10 dogfood walk, defect 1)', async () => {
      // The walk's dead-button finding: setDraftAside only accepted draft or
      // pending_send, so a person taking over a failed draft got a silent
      // 200 with no notice, no set-aside and no activity row. The take-over
      // must work on the failed draft — set aside plus an empty composer is
      // exactly what W-27 promises the control does.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Ami’s words, refused by Gmail.',
        refundAmountCents: 5800,
      });
      // Roll the draft to the failed state the way a refused dispatch does.
      await db.update(amiDraft).set({ status: 'sending' }).where(eq(amiDraft.id, draft.id));
      await markDraftSendFailed(db, { draftId: draft.id, failureMessage: 'Gmail refused it.' });

      expect(
        await takeOverDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          takenById: userId,
        }),
      ).toBe('taken');
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)))[0];
      expect(must(reread, 'failed draft').status).toBe('set_aside');
      // The honest outcome is visible in the log — the handoff line is
      // written, never a silent success with nothing to show.
      const log = await db
        .select()
        .from(activityLog)
        .where(and(eq(activityLog.conversationId, conv.id), eq(activityLog.action, 'handed_off')));
      expect(log).toHaveLength(1);
    });

    it('a dispatch that died mid-flight stops reading Sent and reads failed instead (W-31)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      // The claim took the send, then the process died before the provider
      // answered: status 'sending', the claim stamped over a minute ago.
      const reply = await sendComposerReply(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'On it.',
        senderId: userId,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      const draftId = must(reply, 'composer draft').draftId;
      expect(
        await claimDueDraftForDispatch(db, {
          draftId,
          now: new Date('2026-12-09T10:00:11.000Z'),
        }),
      ).toBeDefined();

      // The next sweep rolls the dead claim to the honest failed state:
      // without this the conversation reads "Sent" forever while nothing
      // went out and nothing ever will.
      await dispatchDueDrafts(db, { stripe, gmail }, new Date('2026-12-09T10:01:12.000Z'));
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draftId)).limit(1))[0];
      expect(must(reread, 'draft').status).toBe('failed');
      expect(must(reread, 'draft').failureMessage).toMatch(/interrupted/);
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      expect(thread.some((row) => row.sentByType === 'user')).toBe(false);

      // A claim still inside the horizon belongs to a live dispatch; the
      // sweep leaves it alone rather than fighting the running worker.
      const liveConv = await seedConversation({ sortConfidence: null, subject: 'Live claim' });
      await seedIncomingGmailMessage(liveConv.id);
      const liveReply = await sendComposerReply(db, {
        organizationId: orgId,
        conversationId: liveConv.id,
        body: 'Still going.',
        senderId: userId,
        now: new Date('2026-12-09T11:00:00.000Z'),
      });
      const liveDraftId = must(liveReply, 'composer draft').draftId;
      expect(
        await claimDueDraftForDispatch(db, {
          draftId: liveDraftId,
          now: new Date('2026-12-09T11:00:11.000Z'),
        }),
      ).toBeDefined();
      await dispatchDueDrafts(db, { stripe, gmail }, new Date('2026-12-09T11:00:40.000Z'));
      const liveRead = (
        await db.select().from(amiDraft).where(eq(amiDraft.id, liveDraftId)).limit(1)
      )[0];
      expect(must(liveRead, 'draft').status).toBe('sending');
    });

    it('an approved send logs as approved, never as Sent alone', async () => {
      // W-27's shape: the person edits the draft, the edit is what
      // sends, and the activity row my code writes must name the
      // approval, not claim Ami answered alone.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Here is the path: Settings > Team.',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );

      const feed = await listWorkspaceActivity(db, orgId);
      const sendRows = feed.filter(
        (row) => row.entry.conversationId === conv.id && row.entry.action === 'sent',
      );
      expect(sendRows).toHaveLength(1);
      expect(must(sendRows[0], 'sent row').draftApprovedByName).toBe('Wren Castellanos');
    });

    it('a >60s send marked failed cannot double-send when it completes late (A-16, W-32)', async () => {
      // Dispatch 1 claims and talks to a provider that takes over a minute.
      // The stale-claim sweep fails the draft (W-31's honest failed state),
      // the person hits Try again, and the retry's dispatch completes.
      // When dispatch 1 finally finishes, its claim stamp no longer
      // matches: it writes nothing to the thread — one reply, not two.
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const reply = await sendComposerReply(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'The one true reply.',
        senderId: userId,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      const draftId = must(reply, 'composer draft').draftId;
      const firstClaim = must(
        await claimDueDraftForDispatch(db, {
          draftId,
          now: new Date('2026-12-09T10:00:11.000Z'),
        }),
        'first claim',
      );

      // The sweep fails the slow claim; Try again re-queues and dispatches.
      await failStaleSendingDrafts(db, {
        now: new Date('2026-12-09T10:01:12.000Z'),
        failureMessage:
          'The send was interrupted before it could finish, so it may not have gone out.',
      });
      expect(
        await retryFailedDraft(db, {
          organizationId: orgId,
          draftId,
          now: new Date('2026-12-09T10:01:15.000Z'),
        }),
      ).toBe('pending');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          { organizationId: orgId, draftId, now: new Date('2026-12-09T10:01:26.000Z') },
        ),
      ).toBe('sent');

      // Dispatch 1's provider finally answers and it tries to complete
      // with its own stale claim stamp: refused, nothing written.
      expect(await markDraftSent(db, { draftId, claimedAt: firstClaim.sentAt! })).toBe(false);
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      expect(thread.filter((row) => row.direction === 'outgoing')).toHaveLength(1);
      expect(thread.find((row) => row.direction === 'outgoing')?.body).toBe('The one true reply.');
    });

    it('a refund without a person or over the cap never runs (W-29)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      // Send-alone drafts have no approver: the refund tick is impossible.
      const aloneDraft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Sending alone.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
        senderType: 'ami',
      });
      const { markDraftSendAlone } = await import('@/data-access/inbox');
      await markDraftSendAlone(db, {
        organizationId: orgId,
        draftId: aloneDraft.id,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: aloneDraft.id,
          now: new Date('2026-12-09T10:00:01.000Z'),
        },
      );
      expect(stripe.refunds).toHaveLength(0);

      // Over the cap the approval itself is refused loudly.
      const overDraft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'A big refund.',
        refundAmountCents: 30000,
      });
      // Over the cap the approval itself is refused as an outcome the
      // screen draws (A-15) — never the raw throw that used to 500 the
      // approval edge (Q-4).
      const refused = await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: overDraft.id,
        approvedById: userId,
        refundApproved: true,
      });
      expect(refused).toBe('refund_over_cap');
      expect(stripe.refunds).toHaveLength(0);
    });

    it('a refund tick with no Stripe connection sends the reply and records the refund as not run (regression: the production 500, PR #61)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'A refund with no Stripe connector.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: true,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      // The degraded connector set an edge builds when the production
      // Stripe adapter is unimplemented (decision 0008): the reply still
      // goes out and the refund is recorded as not run, never thrown.
      const outcome = await dispatchDraft(
        db,
        { gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('sent');
      expect(gmail.outbox).toHaveLength(1);
      expect(stripe.refunds).toHaveLength(0);
      const logged = await db
        .select()
        .from(activityLog)
        .where(eq(activityLog.conversationId, conv.id));
      const refundEntry = logged.find((row) => row.action === 'refunded');
      expect(refundEntry?.detail).toBe('Stripe did not refund: no Stripe connection');
    });

    it('a refund failure blocks the send with honest words (D-2)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'A refund Stripe will refuse.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: true,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      // Stripe is down: the refund cannot settle, so the reply must not go
      // out behind a money move that did not happen.
      stripe.switches.failWith('down');
      const outcome = await dispatchDraft(
        db,
        { stripe, gmail },
        {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('failed');
      expect(gmail.outbox).toHaveLength(0);
      const thread = await db.select().from(message).where(eq(message.conversationId, conv.id));
      expect(thread.every((row) => row.direction === 'incoming')).toBe(true);
      const reread = (await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id)))[0];
      const row = must(reread, 'draft');
      expect(row.status).toBe('failed');
      expect(row.failureMessage).toBe('Stripe did not refund: Stripe is not responding right now.');
      // The refund is still pending on the draft: the retry can run it.
      expect(row.refundChargeId).toBe('ch-duplicate');
      expect(stripe.refunds).toHaveLength(0);
      const logged = await db
        .select()
        .from(activityLog)
        .where(eq(activityLog.conversationId, conv.id));
      expect(logged.find((entry) => entry.action === 'refunded')?.detail).toBe(
        'Stripe did not refund: Stripe is not responding right now.',
      );

      // Try again (W-31): a healthy Stripe refunds first, then the reply
      // goes out — one dispatch, refund before send.
      stripe.switches.reset();
      expect(
        await retryFailedDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:01:00.000Z'),
        }),
      ).toBe('pending');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:01:11.000Z'),
          },
        ),
      ).toBe('sent');
      expect(stripe.refunds).toHaveLength(1);
      expect(stripe.refunds[0]).toMatchObject({ chargeId: 'ch-duplicate', amountUsd: 58 });
      expect(gmail.outbox).toHaveLength(1);
    });

    it('a refund that succeeded is never refunded twice by a later retry (D-2)', async () => {
      const conv = await seedConversation({ sortConfidence: null });
      await seedIncomingGmailMessage(conv.id);
      const draft = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'The refund lands, then Gmail refuses.',
        refundAmountCents: 5800,
        refundChargeId: 'ch-duplicate',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: draft.id,
        approvedById: userId,
        refundApproved: true,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      // The refund settles; the send fails after it.
      gmail.switches.failWith('refused');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:00:11.000Z'),
          },
        ),
      ).toBe('failed');
      expect(stripe.refunds).toHaveLength(1);

      // Try again: the send retries alone — the refund is spent, not
      // repeated, and no refund is lost after a send failure.
      gmail.switches.reset();
      expect(
        await retryFailedDraft(db, {
          organizationId: orgId,
          draftId: draft.id,
          now: new Date('2026-12-09T10:01:00.000Z'),
        }),
      ).toBe('pending');
      expect(
        await dispatchDraft(
          db,
          { stripe, gmail },
          {
            organizationId: orgId,
            draftId: draft.id,
            now: new Date('2026-12-09T10:01:11.000Z'),
          },
        ),
      ).toBe('sent');
      expect(stripe.refunds).toHaveLength(1);
      expect(gmail.outbox).toHaveLength(1);
      const logged = await db
        .select()
        .from(activityLog)
        .where(eq(activityLog.conversationId, conv.id));
      const refundEntries = logged.filter((entry) => entry.action === 'refunded');
      expect(refundEntries).toHaveLength(1);
      expect(must(refundEntries[0], 'refund entry').detail).toContain('Refunded $58.00 in Stripe');
    });

    it('replies to a Slack-origin conversation through the Slack connector (C-11)', async () => {
      const conv = await seedConversation();
      await seedIncomingSlackMessage(conv.id);
      const created = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Try version 2.3.',
      });
      const approved = await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: created.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });
      expect(approved).toBe('pending');

      const slack = createSlackDouble();
      // Without the fix the dispatch never consulted the Slack connector: a
      // Slack-origin conversation routed through Gmail and failed there.
      const outcome = await dispatchDraft(
        db,
        { slack },
        {
          organizationId: orgId,
          draftId: created.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('sent');
      expect(gmail.outbox).toHaveLength(0);
      expect(slack.outbox).toHaveLength(1);
      // The reply lands in the customer's channel and thread, not just a ts.
      expect(slack.outbox[0]).toMatchObject({
        channelId: 'C-shared-support',
        threadId: '1779000000.100100',
        text: 'Try version 2.3.',
      });
      const stored = await db
        .select()
        .from(message)
        .where(and(eq(message.conversationId, conv.id), eq(message.direction, 'outgoing')));
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        channel: 'slack',
        externalThreadId: '1779000000.100100',
        externalChannelId: 'C-shared-support',
      });
    });

    it('reports the honest failure when the Slack thread carries no channel', async () => {
      const conv = await seedConversation();
      // A thread stored before the channel id was persisted: the ts alone
      // cannot name a channel, so the send fails instead of guessing.
      await db
        .insert(message)
        .values([
          buildMessage({
            organizationId: orgId,
            conversationId: conv.id,
            channel: 'slack',
            externalThreadId: '1779000000.100100',
          }),
        ])
        .returning();
      const created = await createAmiDraft(db, {
        organizationId: orgId,
        conversationId: conv.id,
        body: 'Try version 2.3.',
      });
      await approveDraftForSend(db, {
        organizationId: orgId,
        draftId: created.id,
        approvedById: userId,
        refundApproved: false,
        now: new Date('2026-12-09T10:00:00.000Z'),
      });

      const outcome = await dispatchDraft(
        db,
        { slack: createSlackDouble() },
        {
          organizationId: orgId,
          draftId: created.id,
          now: new Date('2026-12-09T10:00:11.000Z'),
        },
      );
      expect(outcome).toBe('failed');
      const failed = (await db.select().from(amiDraft).where(eq(amiDraft.id, created.id)))[0];
      expect(must(failed, 'draft').status).toBe('failed');
      expect(must(failed, 'draft').failureMessage).toContain('Slack');
    });
  });
});

describe('the composer reply never crosses workspaces (audit finding 2)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let otherHoleId: string;
  let userId: string;
  let otherCustomerId: string;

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
        buildPigeonhole({ organizationId: orgId, sortOrder: 0 }),
        buildPigeonhole({ organizationId: otherOrgId, sortOrder: 0 }),
      ])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
    otherHoleId = must(holes[1], 'pigeonhole').id;
    const otherCustomers = await db
      .insert(customer)
      .values([buildCustomer({ organizationId: otherOrgId })])
      .returning();
    otherCustomerId = must(otherCustomers[0], 'customer').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedForeignConversation() {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: otherOrgId,
          pigeonholeId: otherHoleId,
          customerId: otherCustomerId,
          subject: 'The victim conversation',
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  async function seedOwnConversation() {
    const ownCustomers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId, name: 'Wren Dougherty' }))
      .returning();
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId: must(ownCustomers[0], 'customer').id,
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  it('a reply to another workspace’s conversation is refused (W-63)', async () => {
    // The victim workspace's conversation — the id an attacker must know.
    const foreign = await seedForeignConversation();

    // The attack: a signed-in user of orgId calls the composer action with
    // the victim conversation's id and their own text.
    const reply = await sendComposerReply(db, {
      organizationId: orgId,
      conversationId: foreign.id,
      body: 'Sent from the wrong workspace.',
      senderId: userId,
      now: new Date('2026-12-09T10:00:00.000Z'),
    });
    expect(reply).toBeUndefined();

    // Nothing was written anywhere: no draft, no activity row, no thread
    // message — the victim's data was never touched.
    expect(await db.select().from(amiDraft)).toHaveLength(0);
    expect(await db.select().from(activityLog)).toHaveLength(0);
    const foreignThread = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, foreign.id));
    expect(foreignThread.some((row) => row.direction === 'outgoing')).toBe(false);
  });

  it('a reply to the caller’s own conversation still drafts and approves (W-27)', async () => {
    const mine = await seedOwnConversation();

    const reply = await sendComposerReply(db, {
      organizationId: orgId,
      conversationId: mine.id,
      body: 'Handling this one myself.',
      senderId: userId,
      now: new Date('2026-12-09T10:00:00.000Z'),
    });
    const draftId = must(reply, 'composer draft').draftId;
    const draftRows = await db.select().from(amiDraft).where(eq(amiDraft.id, draftId));
    expect(must(draftRows[0], 'draft').status).toBe('pending_send');
  });

  it('the activity feed does not surface a foreign conversation’s subject, customer or pigeonhole (W-63)', async () => {
    const foreign = await seedForeignConversation();

    // The read-leak shape from the audit: a row in my workspace's log that
    // names a foreign conversation id.
    await db
      .insert(activityLog)
      .values(
        buildActivityLogEntry({
          organizationId: orgId,
          conversationId: foreign.id,
          action: 'drafted',
        }),
      )
      .returning();

    const rows = await listWorkspaceActivity(db, orgId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.subject).toBeNull();
    expect(rows[0]?.customerName).toBeNull();
    expect(rows[0]?.pigeonholeName).toBeNull();
  });

  it('the activity feed still shows its own conversations’ subject, customer and pigeonhole (W-41)', async () => {
    const mine = await seedOwnConversation();
    await db
      .insert(activityLog)
      .values(
        buildActivityLogEntry({
          organizationId: orgId,
          conversationId: mine.id,
          action: 'drafted',
        }),
      )
      .returning();

    const rows = await listWorkspaceActivity(db, orgId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.subject).toBe(mine.subject);
    expect(rows[0]?.customerName).toBe('Wren Dougherty');
    expect(rows[0]?.pigeonholeName).toBeDefined();
  });
});
