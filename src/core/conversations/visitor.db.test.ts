/**
 * The visitor chat domain against a real (PGlite) database, with the Ami
 * and email doubles from PR #5: a first message sorts and files the chat
 * (C-6), How-to at Send answers in seconds (C-7), "Talk to a person" moves
 * it to Needs a human and a person's reply lands in the same thread (C-8),
 * and the email fallback goes out when the visitor left an address and
 * closed the page (C-9) — twice-fired pagehide included.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';

import {
  attachVisitorEmail,
  authorizeVisitorSite,
  emailFallbackIfClosed,
  handVisitorToPerson,
  readVisitorChat,
  sendVisitorMessage,
  setVisitorKnowledgeScopeForTests,
} from './visitor';
import { countInboxRows, listInboxRows, listPigeonholeRows } from './queue';
import { answerConversation } from '@/core/ami/answer';
import { getConversationDetail } from './detail';
import { saveWidgetSites } from '@/core/connectors/connect';
import { ensureWorkspaceForUser } from '@/core/setup/service';
import { createSignupAlertDouble } from '@/emulated/signup-alert-double';
import {
  addMessage,
  countAmiSentSince,
  createAmiDraft,
  getConversation,
  moveConversationState,
} from '@/data-access/inbox';
import { getHandoffForConversation } from '@/data-access/conversations';
import { approveDraftForSend } from '@/core/ami/send';
import { getSubscription, updateSubscription } from '@/data-access/billing';
import { createAmiDouble } from '@/emulated/ami-double';
import { createEmailDouble } from '@/emulated/email-double';
import { createGmailDouble } from '@/emulated/gmail-double';
import { buildMember, buildOrganization, buildPigeonhole, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  activityLog,
  amiDraft,
  chatWidgetSite,
  connector,
  conversation,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

/** The thread's Ami lines — the quiet rule (defect 3) bars new ones, not old ones. */
function amiLineCountOf(state: { messages: { role: string }[] }): number {
  return state.messages.filter((message) => message.role === 'ami').length;
}

describe('visitor chat (PGlite, Ami and email doubles)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let wrenId: string;
  let howToId: string;
  let needsHumanId: string;
  const widgetKey = 'wk-test-birdseed';

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const orgRows = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Bird Seed', supportAddress: 'support@birdseed.example' }))
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    const wrenRows = await db
      .insert(user)
      .values(buildUser({ name: 'Wren Castellanos' }))
      .returning();
    const wren = must(wrenRows[0], 'Wren');
    wrenId = wren.id;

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
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
          ownerId: wren.id,
          sortOrder: 7,
        }),
      ])
      .returning();
    howToId = must(
      holeRows.find((hole) => hole.nameKey === 'how-to'),
      'How-to',
    ).id;
    needsHumanId = must(
      holeRows.find((hole) => hole.nameKey === 'needs-a-human'),
      'Needs a human',
    ).id;

    await db.insert(member).values(
      buildMember({
        organizationId: orgId,
        userId: wren.id,
        role: 'owner',
      }),
    );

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
      connectorId: must(connectorRows[0], 'widget connector').id,
      origin: 'https://docs.birdseed.example',
    });
  });

  afterAll(async () => {
    await client?.close();
  });

  it('refuses anything not on the allow-list with the C-10 refusal for its cause', async () => {
    const noKey = await authorizeVisitorSite(db, {
      widgetKey: undefined,
      origin: 'https://docs.birdseed.example',
    });
    expect(noKey).toEqual({ ok: false, reason: 'not_set_up' });

    const unknownKey = await authorizeVisitorSite(db, {
      widgetKey: 'wk-nope',
      origin: 'https://docs.birdseed.example',
    });
    expect(unknownKey).toEqual({ ok: false, reason: 'not_set_up' });

    const unallowed = await authorizeVisitorSite(db, { widgetKey, origin: 'https://evil.example' });
    expect(unallowed).toEqual({ ok: false, reason: 'not_allowed' });

    const allowed = await authorizeVisitorSite(db, {
      widgetKey,
      origin: 'https://docs.birdseed.example',
    });
    expect(allowed).toEqual({ ok: true, organizationId: orgId });
  });

  it('accepts a site the way the Connectors page saves it: bare host, full-origin request (C-10)', async () => {
    // saveWidgetSites normalizes each line with normalizeSiteOrigin, which
    // strips the scheme, path and port and stores a bare host. The visitor's
    // request carries the full origin from the Referer. This is the T9 walk
    // refusal: an exact origin saved in the UI still refused every visitor.
    await saveWidgetSites(db, { organizationId: orgId, text: 'docs.birdseed.example' });
    const saved = await authorizeVisitorSite(db, {
      widgetKey,
      origin: 'https://docs.birdseed.example',
    });
    expect(saved).toEqual({ ok: true, organizationId: orgId });

    // The same origin with a trailing slash or different case still matches.
    const withSlash = await authorizeVisitorSite(db, {
      widgetKey,
      origin: 'https://docs.birdseed.example/',
    });
    expect(withSlash).toEqual({ ok: true, organizationId: orgId });

    const refused = await authorizeVisitorSite(db, { widgetKey, origin: 'https://evil.example' });
    expect(refused).toEqual({ ok: false, reason: 'not_allowed' });
  });

  it('applies an allowed-site edit to the next visitor with no stale cache (T12)', async () => {
    await saveWidgetSites(db, { organizationId: orgId, text: 'fresh.birdseed.example' });
    const added = await authorizeVisitorSite(db, {
      widgetKey,
      origin: 'https://fresh.birdseed.example',
    });
    expect(added).toEqual({ ok: true, organizationId: orgId });

    await saveWidgetSites(db, { organizationId: orgId, text: 'docs.birdseed.example' });
    const removed = await authorizeVisitorSite(db, {
      widgetKey,
      origin: 'https://fresh.birdseed.example',
    });
    expect(removed).toEqual({ ok: false, reason: 'not_allowed' });
  });

  it('files the first message in the sorted hole and answers at once at Send (C-6, C-7)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('ami');
    expect(state.messages).toHaveLength(2);
    expect(state.messages[0]).toMatchObject({
      role: 'visitor',
      body: 'How do I import my seed catalog?',
    });
    expect(state.messages[1]).toMatchObject({
      role: 'ami',
      body: 'Here is a starting point for your reply.',
    });
  });

  it('the chat edge curls Ami prose and leaves embedded code straight (Q-10, todo_zEkbFRpT)', async () => {
    // The double hands back straight-apostrophe prose with a fenced block,
    // exactly the model output the Dec 10 retest flagged. The edge at the
    // widget — the last road a visitor's words travel — must curl the
    // prose and pass the fence byte-identical, whatever produced the text.
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    ami.setDraftText(
      [
        "It looks like the retry didn't reach our side.",
        '',
        '```',
        'stripe charges list --limit 5',
        '```',
        '',
        "If it's still missing, we'll refund the duplicate.",
      ].join('\n'),
    );
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-q10',
      text: 'I was charged twice.',
    });
    const amiBubble = state.messages.find((message) => message.role === 'ami');
    expect(amiBubble?.body).toContain('didn’t');
    expect(amiBubble?.body).toContain('we’ll');
    expect(amiBubble?.body).toContain('stripe charges list --limit 5');
    expect(amiBubble?.body).not.toContain("'");
  });

  it('stores the chat subject as the first line up to 120 characters (D-15)', async () => {
    // The old 60-char cut left the conversation H1 mid-thought
    // ("[Pigeon test, Draft only le\u2026"); the stored subject now keeps
    // the whole first line to 120, and the list truncates its own row.
    const longLine =
      'How do I pause Ami for a day? [Pigeon test, Draft only lets Ami draft, never send, while I am away from the studio entirely]';
    expect(longLine.length).toBeGreaterThan(120);
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-d15',
      text: longLine,
    });
    const stored = await db
      .select({ subject: conversation.subject })
      .from(conversation)
      .where(eq(conversation.id, state.conversationId));
    // Over 120: kept to the 120-char cut, mid-thought ellipsis included.
    expect(stored[0]?.subject.startsWith('How do I pause Ami for a day?')).toBe(true);
    expect(stored[0]?.subject.length).toBe(120);
    expect(stored[0]?.subject.endsWith('\u2026')).toBe(true);

    // A first line that fits stays whole — the H1 shows the visitor's
    // full words, uncut at the old 60.
    const fits = 'How do I pause Ami for a day? [Pigeon test, Draft only lets Ami draft]';
    const short = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-d15-short',
      text: fits,
    });
    const shortStored = await db
      .select({ subject: conversation.subject })
      .from(conversation)
      .where(eq(conversation.id, short.conversationId));
    expect(shortStored[0]?.subject).toBe(fits);
  });

  it('keeps the synthetic visitor address out of the conversation detail (D-16)', async () => {
    // A fresh chat visitor carries the marker address; the detail mapper
    // hands the panel null until a real address replaces it (C-9).
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-d16',
      text: 'How do I import my seed catalog?',
    });
    const detail = await getConversationDetail(db, orgId, state.conversationId);
    expect(detail?.customer.email).toBeNull();

    // Once the visitor saves a real address, the panel shows it.
    await attachVisitorEmail(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      visitorToken: 'visitor-token-d16',
      email: 'imani@birdseed.example',
    });
    const after = await getConversationDetail(db, orgId, state.conversationId);
    expect(after?.customer.email).toBe('imani@birdseed.example');
  });

  it('the chat sort writes its own sorted line, so a later handoff never reads as the sort (W-33)', async () => {
    // The Dec 10 production shape (Trypigeon, 03:25 UTC): every ordinary
    // hole sits at Draft only, the sort chose How-to at 96, and the thread
    // ended in Needs a human carrying the "Sorted by Ami, 96% sure" chip.
    // With no sorted line the log held only the handoff, so the row read
    // as if the classifier itself had sorted into the reserved hole. The
    // log must carry the sort's own destination hole and confidence.
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 96 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-sorted-line',
      text: 'How do I connect Slack so my team gets pinged?',
    });

    // The thread stays in the hole the sort chose (CH-1's Draft only path).
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(howToId);
    expect(row?.sortConfidence).toBe(96);
    expect(row?.handoffReason).toBeNull();

    // The log names the sort itself: destination hole and confidence,
    // the answer pipeline's detail shape. (At Draft only a 'drafted'
    // line follows; the shape this pins is that the sort is logged and
    // no handoff line ever stands in for it.)
    const entries = await db
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.organizationId, orgId),
          eq(activityLog.conversationId, state.conversationId),
        ),
      );
    expect(entries[0]).toMatchObject({
      action: 'sorted',
      actorType: 'ami',
      // The detail speaks the hole's NAME, not its id (#281's fix): the
      // retest found "Sorted into c658899f-…, 96% sure." where the summary
      // line says How-to.
      detail: 'Sorted into How-to, 96% sure.',
    });
    expect(entries.map((entry) => entry.action)).not.toContain('handed_off');
  });

  it('stores a draft instead of the holding line when the hole is Draft only (CH-1)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('ami');

    // Second message on a hole downgraded below Send: Ami drafts and waits
    // for a person to send it — the sort tester's promise — instead of the
    // holding line and the move to Needs a human the chat path used to do.
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));
    const after = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'And how do I export it?',
    });
    // No holding line: the last bubble is still the visitor's own message;
    // the reply waits in the composer as a draft.
    expect(after.messages.at(-1)).toMatchObject({
      role: 'visitor',
      body: 'And how do I export it?',
    });

    // The draft is stored, pending, in the sorted hole — no handoff.
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      conversationId: state.conversationId,
      body: 'Here is a starting point for your reply.',
      status: 'draft',
      senderType: 'ami',
    });
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(howToId);
    expect(row?.handoffReason).toBeNull();

    // The queue row shows a draft is waiting, not a step back.
    const inboxRows = await listInboxRows(db, orgId);
    const thisRow = inboxRows.find((inboxRow) => inboxRow.id === state.conversationId);
    expect(thisRow?.chip).not.toBe('Ami stepped back');
  });

  it('still holds with the standing line when the hole is Never Ami (W-28)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-never',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('ami');

    await db.update(pigeonhole).set({ autonomy: 'never' }).where(eq(pigeonhole.id, howToId));
    const after = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-never',
      text: 'And how do I export it?',
    });
    expect(after.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });
    // W-3: the holding promise moves the thread to Needs a human, and no
    // draft is written for a hole Ami may not touch.
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(needsHumanId);
    expect(row?.handoffReason).toBe('ami_stepped_back');
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(0);
  });

  it('strips em dashes from the chat draft whatever the adapter wrote (Q-5)', async () => {
    const ami = createAmiDouble({
      sorting: { pigeonholeId: 'how-to', confidence: 95 },
      draftText: 'Sure — open Settings \u2014 Team – and add them',
    });
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-dashes',
      text: 'How do I add a teammate?',
    });
    void state;
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.body).toBe('Sure - open Settings - Team - and add them');
  });

  it('at the Fledgling limit the chat still arrives — unsorted, held, and counted (W-67)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const sorts: unknown[] = [];
    const innerSort = ami.sort.bind(ami);
    ami.sort = async (request) => {
      sorts.push(request);
      return innerSort(request);
    };

    // At the limit: the meter counts the conversation the limit refuses,
    // so Ami is already paused at exactly 100 used — the state the T9 walk
    // caught (the notice showing, the counter advancing 100 → 101, and a
    // fresh chat still auto-sorted into Bug at 95%).
    await updateSubscription(db, orgId, { conversationsUsed: 100 });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-limit',
      text: 'The export button is missing',
    });

    // The message arrived and got the holding line, never a draft.
    expect(state.messages).toHaveLength(2);
    expect(state.messages[0]).toMatchObject({
      role: 'visitor',
      body: 'The export button is missing',
    });
    expect(state.messages[1]).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });
    // Ami did not sort: the chat is unsorted. W-3: the holding line is a
    // promise of a person, so the thread moves to Needs a human with the
    // reason naming Ami as the one who stepped back.
    expect(sorts).toEqual([]);
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(needsHumanId);
    expect(row?.sortConfidence).toBeNull();
    expect(row?.handoffReason).toBe('ami_stepped_back');
    // And the meter tells the truth about the arrival: 100 → 101.
    expect((await getSubscription(db, orgId))?.conversationsUsed).toBe(101);
  });

  it('hands off to Needs a human and a person reply lands in the same thread (C-8)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const before = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'Can you delete my account?',
    });
    expect(before.phase).toBe('ami');

    const handed = await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: before.conversationId,
      visitorToken: 'visitor-token-1',
    });
    expect(handed.phase).toBe('person');
    expect(handed.messages.at(-1)?.role).toBe('ami');
    expect(handed.messages.at(-1)?.body).toContain('Wren');

    // A visitor tap is not an Ami step-back, so no step-back reason is
    // recorded and no reason chip words on the Needs a human row (W-34).
    const handedRow = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, before.conversationId));
    expect(handedRow[0]?.handoffReason).toBeNull();
    const queueRows = await listPigeonholeRows(db, orgId, needsHumanId, 'all');
    expect(queueRows.find((row) => row.id === before.conversationId)?.reasonChip).toBeNull();

    // Wren replies through the shared conversation domain; the visitor's
    // poll sees it in the same thread.
    await addMessage(db, {
      id: randomUUID(),
      conversationId: before.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Hi, Wren here — deleting your account now.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });
    const after = await readVisitorChat(db, orgId, before.conversationId, 'visitor-token-1');
    expect(after.phase).toBe('person');
    expect(after.messages.at(-1)).toMatchObject({
      role: 'person',
      body: 'Hi, Wren here — deleting your account now.',
    });
    // A plain composer reply carries no draft, so the toast reads neutral.
    expect(after.personReplyRefunded).toBe(false);
  });

  it('stamps the Talk-to-a-person handoff as a holding reply with its note (W-3, A-13)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const amiAnswers = () => countAmiSentSince(db, orgId, new Date(0));

    // The production repro: a fresh visitor taps "Talk to a person" without
    // writing a word, and the Needs a human row mis-chips "Sent by Ami"
    // while the sidebar reads "1 answered alone today".
    const tapped = await handVisitorToPerson(db, {
      organizationId: orgId,
      visitorToken: 'visitor-token-tap',
    });
    const tappedLine = tapped.messages.at(-1);
    expect(tappedLine?.role).toBe('ami');
    const tappedRows = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, tapped.conversationId));
    // AL-7: the persisted marker the queue chip reads — the row is Ami's
    // voice but a step back, not a send.
    expect(tappedRows.filter((row) => row.sentByType === 'ami').at(-1)?.isHoldingReply).toBe(true);
    // W-8: the note pairs the line's body exactly — the body join the
    // answered-alone counts read.
    const tappedNote = await getHandoffForConversation(db, orgId, tapped.conversationId);
    expect(tappedNote?.holdingReplyBody).toBe(tappedLine?.body);
    const tappedQueue = await listPigeonholeRows(db, orgId, needsHumanId, 'all');
    const tappedRow = tappedQueue.find((row) => row.id === tapped.conversationId);
    expect(tappedRow?.chip).toBe('Ami stepped back');
    // The build-owner decision stands: a visitor tap records no reason.
    expect(tappedRow?.reasonChip).toBeNull();
    // A-13: the promise is not an answer — the count must not move.
    expect(await amiAnswers()).toBe(0);

    // The mid-chat tap: the visitor wrote words first, then asked for a
    // person. The same persisted facts must ride this path too.
    const wrote = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-tap-wrote',
      text: 'How do I import my seed catalog?',
    });
    const answersBeforeTap = await amiAnswers();
    await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: wrote.conversationId,
      visitorToken: 'visitor-token-tap-wrote',
    });
    const wroteRows = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, wrote.conversationId));
    const wroteAmiRows = wroteRows.filter((row) => row.sentByType === 'ami');
    expect(wroteAmiRows.at(-1)?.isHoldingReply).toBe(true);
    const wroteNote = await getHandoffForConversation(db, orgId, wrote.conversationId);
    expect(wroteNote?.holdingReplyBody).toBe(wroteAmiRows.at(-1)?.body);
    const wroteQueue = await listPigeonholeRows(db, orgId, needsHumanId, 'all');
    expect(wroteQueue.find((row) => row.id === wrote.conversationId)?.chip).toBe(
      'Ami stepped back',
    );
    // The tap adds no answered-alone count beyond what Ami's chat answer
    // before it already contributed.
    expect(await amiAnswers()).toBe(answersBeforeTap);
  });

  it('marks the poll state refunded only when the sent draft carried the approved refund (W-39)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const before = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-refund',
      text: 'I was charged twice this month.',
    });
    const handed = await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: before.conversationId,
      visitorToken: 'visitor-token-refund',
    });
    expect(handed.phase).toBe('person');

    // The draft Wren approves offers the refund and carries the tick: the
    // same three facts send.ts refunds on.
    const draft = await createAmiDraft(db, {
      organizationId: orgId,
      conversationId: before.conversationId,
      body: 'Refunding the duplicate now.',
      refundAmountCents: 5800,
      refundChargeId: 'ch-duplicate',
      senderType: 'user',
    });
    await db
      .update(amiDraft)
      .set({ status: 'sent', refundApproved: true, sentAt: new Date() })
      .where(eq(amiDraft.id, draft.id));

    const after = await readVisitorChat(db, orgId, before.conversationId, 'visitor-token-refund');
    expect(after.personReplyRefunded).toBe(true);

    // The same draft without the person's tick reads neutral: an approved-
    // without-refund send dispatches no refund (send.ts), so the widget
    // never promises one.
    await db.update(amiDraft).set({ refundApproved: false }).where(eq(amiDraft.id, draft.id));
    const unapproved = await readVisitorChat(
      db,
      orgId,
      before.conversationId,
      'visitor-token-refund',
    );
    expect(unapproved.personReplyRefunded).toBe(false);
  });

  it('a model-down first message still files the chat and holds (A-8)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    ami.switches.failWith('down');
    // The old code sorted before storing: the failure surfaced as a 503 and
    // the visitor's words vanished. Now the row is stored first.
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-model-down',
      text: 'The export button is missing',
    });
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row).toBeDefined();
    expect(row?.sortConfidence).toBeNull();
    // The honest holding reply, not an error: a person owes the answer.
    expect(state.phase).toBe('person');
    expect(state.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });
    expect(row?.handoffReason).toBe('ami_stepped_back');
  });

  it('chat replies honor Ami’s paused flag, the confidence floor, and a handoff (A-9)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    let draftCalls = 0;
    const innerDraft = ami.draft.bind(ami);
    ami.draft = async (request) => {
      draftCalls += 1;
      return innerDraft(request);
    };

    // W-43: the workspace paused Ami — the chat holds, the model is not asked.
    await db
      .update(organization)
      .set({ amiPausedAt: new Date() })
      .where(eq(organization.id, orgId));
    const paused = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-paused',
      text: 'How do I import my seed catalog?',
    });
    expect(paused.messages.at(-1)?.body).toContain('a person will follow up');
    expect(draftCalls).toBe(0);

    // W-30: a sort under the hole's floor drafts nothing in the chat either.
    await db.update(organization).set({ amiPausedAt: null }).where(eq(organization.id, orgId));
    const low = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 59 } });
    const underFloor = await sendVisitorMessage(db, low, {
      organizationId: orgId,
      visitorToken: 'visitor-token-floor',
      text: 'How do I export my seed catalog?',
    });
    expect(underFloor.messages.at(-1)?.body).toContain('a person will follow up');

    // W-29: a handed-off conversation stays with the person — a follow-up
    // from the visitor never hands the thread back to Ami.
    const handed = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const before = await sendVisitorMessage(db, handed, {
      organizationId: orgId,
      visitorToken: 'visitor-token-handoff',
      text: 'Can you delete my account?',
    });
    await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: before.conversationId,
      visitorToken: 'visitor-token-handoff',
    });
    const after = await sendVisitorMessage(db, handed, {
      organizationId: orgId,
      visitorToken: 'visitor-token-handoff',
      text: 'Also, what is your price for a team plan?',
    });
    expect(after.messages.at(-1)?.body).not.toBe('Here is a starting point for your reply.');
    const row = await getConversation(db, orgId, before.conversationId);
    // A visitor tap is not an Ami step-back: no reason chip (build-owner
    // decision on todo_iYQYLNRy, PR #199).
    expect(row?.handoffReason).toBeNull();
  });

  it('a visitor-initiated handoff records no reason chip (W-2, PR #199)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const price = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-price',
      text: 'What is your price for a team of ten?',
    });
    await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: price.conversationId,
      visitorToken: 'visitor-token-price',
    });
    const priceRow = await getConversation(db, orgId, price.conversationId);
    expect(priceRow?.handoffReason).toBeNull();

    const plain = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-plain',
      text: 'The export button is broken',
    });
    await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: plain.conversationId,
      visitorToken: 'visitor-token-plain',
    });
    const plainRow = await getConversation(db, orgId, plain.conversationId);
    // What the visitor asked plays no part: a visitor tap is not an Ami
    // step-back, so no reason is recorded at all.
    expect(plainRow?.handoffReason).toBeNull();
  });

  it('a draft that fails mid-chat holds with the standing line instead of a 503 (W-4)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    ami.draft = async () => {
      throw new Error('the model died mid-draft');
    };
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-draft-down',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('person');
    expect(state.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.handoffReason).toBe('ami_stepped_back');
  });

  it('opens a thread in Needs a human when the visitor asks for a person before writing anything (C-8)', async () => {
    // customer.html: "Choose Talk to a person at any time." With no
    // conversation yet, the handoff opens the thread instead of refusing.
    const handed = await handVisitorToPerson(db, {
      organizationId: orgId,
      visitorToken: 'visitor-empty-handoff',
    });
    expect(handed.phase).toBe('person');
    expect(handed.conversationId).toBeTruthy();
    // The only visitor act is the tap; the chat shows Ami's handoff line.
    expect(handed.messages).toHaveLength(1);
    expect(handed.messages[0]).toMatchObject({ role: 'ami' });

    const rows = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, handed.conversationId));
    expect(rows[0]).toMatchObject({
      // The row says what the visitor did (retest defect 7): a tap, no
      // message yet — the tapped control is the only utterance.
      subject: 'Asked for a person, no message yet',
      pigeonholeId: needsHumanId,
      status: 'needs_you',
      visitorToken: 'visitor-empty-handoff',
    });
  });

  it('a leashed chat keeps its draft in its sorted hole; a holding reply still moves it to Needs a human (W-3, CH-1)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    // Trypigeon production: How-to sits at Draft only. Since CH-1 (PR #277,
    // owner-decided) the leashed chat gets a stored draft and stays in the
    // hole the sort chose — no holding line, no handoff. The old W-3 pin
    // (holding line + Needs a human at Draft only) predates that decision
    // and contradicted the CH-1 test beside it.
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));

    const leashed = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-w3',
      text: 'How do I get started?',
    });
    // No holding line: the last bubble is the visitor's own message; the
    // reply waits in the composer as a draft.
    expect(leashed.messages.at(-1)).toMatchObject({
      role: 'visitor',
      body: 'How do I get started?',
    });
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      conversationId: leashed.conversationId,
      status: 'draft',
      senderType: 'ami',
    });

    // The thread stays in the hole the sort chose — no step-back chip, and
    // the Needs you pill does not count it.
    const leashedRow = await getConversation(db, orgId, leashed.conversationId);
    expect(leashedRow?.pigeonholeId).toBe(howToId);
    expect(leashedRow?.handoffReason).toBeNull();
    const leashedQueueRows = await listInboxRows(db, orgId, 'needs_you');
    expect(
      leashedQueueRows.find((queueRow) => queueRow.id === leashed.conversationId),
    ).toBeUndefined();

    // The genuine W-3 leg (retest defect 1) still holds wherever a holding
    // reply is due: when the model fails mid-draft, Ami gives the standing
    // line and enters the person phase — that handoff moves the thread to
    // Needs a human and the Needs you pill counts it.
    const failingAmi = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    failingAmi.draft = async () => {
      throw new Error('the model died mid-draft');
    };
    const held = await sendVisitorMessage(db, failingAmi, {
      organizationId: orgId,
      visitorToken: 'visitor-token-w3-held',
      text: 'The export button is broken',
    });
    expect(held.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });

    // The holding reply IS a handoff: the thread lands in Needs a human.
    const heldRow = await getConversation(db, orgId, held.conversationId);
    expect(heldRow?.pigeonholeId).toBe(needsHumanId);
    expect(heldRow?.status).toBe('needs_you');
    // The holding reply is a step-back with a truthful reason: Ami promised
    // a person, so the chip names who owes the reply ('Ami stepped back',
    // W-34) instead of a guessed 'Contract question' (PR #199's never
    // invent — the reason is real, not derived).
    expect(heldRow?.handoffReason).toBe('ami_stepped_back');

    // The Needs you pill counts it, and the row never reads the lying
    // 'Sent by Ami' — AL-7 words a holding line as a step back.
    expect(await countInboxRows(db, orgId, 'needs_you')).toBeGreaterThanOrEqual(1);
    const queueRows = await listInboxRows(db, orgId, 'needs_you');
    expect(queueRows.find((queueRow) => queueRow.id === held.conversationId)?.chip).toBe(
      'Ami stepped back',
    );

    // A follow-up while nobody has replied keeps the thread where the
    // promise put it.
    await sendVisitorMessage(db, failingAmi, {
      organizationId: orgId,
      visitorToken: 'visitor-token-w3-held',
      text: 'Still here',
    });
    const after = await getConversation(db, orgId, held.conversationId);
    expect(after?.pigeonholeId).toBe(needsHumanId);
  });

  it('keeps Ami quiet once a person has replied (retest defect 3)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-quiet',
      text: 'I was charged twice this month.',
    });
    await handVisitorToPerson(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      visitorToken: 'visitor-token-quiet',
    });
    await addMessage(db, {
      id: randomUUID(),
      conversationId: state.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Hi, Wren here — refunding the duplicate now.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });
    // Ami's first answer stays; the quiet rule bars only NEW Ami lines.
    const amiLinesBefore = amiLineCountOf(
      await readVisitorChat(db, orgId, state.conversationId, 'visitor-token-quiet'),
    );

    // The visitor's follow-up after the person's reply gets no Ami line:
    // the thread is the person's, not Ami's (the leash must respect a
    // person's reply, not only the handoff).
    const followUp = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-quiet',
      text: 'Thanks — any update?',
    });
    expect(followUp.messages.at(-1)?.role).toBe('visitor');
    expect(amiLineCountOf(followUp)).toBe(amiLinesBefore);
  });

  it('grounds the follow-up draft on the newest open question, not the answered one (retest defect 2, AMI-2)', async () => {
    // The retest's thread shape on the chat edge: the visitor asked about
    // snoozing, Ami answered (Send autonomy), and the visitor asked
    // something new. The next draft grounds on the full thread (W-7) but
    // its assignment is only the visitor's newest unanswered message.
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-open-q',
      text: 'Can I snooze a conversation?',
    });
    await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-open-q',
      text: 'Got it. How do I rename a pigeonhole?',
    });
    expect(ami.lastDraftText()).toContain('Customer: Can I snooze a conversation?');
    expect(ami.lastOpenQuestion()).toBe('Got it. How do I rename a pigeonhole?');
  });

  it('does not draft for an empty handoff and says so in the row (retest defects 7, 8)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const handed = await handVisitorToPerson(db, {
      organizationId: orgId,
      visitorToken: 'visitor-empty-w3',
    });

    // The row says what happened: a tap, no message yet (defect 7).
    const row = await getConversation(db, orgId, handed.conversationId);
    expect(row?.subject).toBe('Asked for a person, no message yet');
    // And the line to the visitor does not claim to carry words it was
    // never given (defect 8).
    expect(handed.messages[0]?.body).not.toContain('with everything so far');

    // The catch-up pipeline must not sort or draft for a thread sitting in
    // Needs a human — Trypigeon runs that hole at Draft only, which is how
    // a draft for an empty handoff reached production.
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId: handed.conversationId,
    });
    expect(result.ok ? result.outcome : result.reason).toBe('skipped');
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, handed.conversationId));
    expect(drafts).toHaveLength(0);
    const after = await getConversation(db, orgId, handed.conversationId);
    expect(after?.sortConfidence).toBeNull();
  });

  it('refuses a poll with the wrong visitor token', async () => {
    const ami = createAmiDouble();
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'Hello?',
    });
    await expect(
      readVisitorChat(db, orgId, state.conversationId, 'visitor-token-other'),
    ).rejects.toThrow();
  });

  it('hands off in a workspace created through real sign-up, whose built-in keys are hyphenated (T7)', async () => {
    // `ensureWorkspaceForUser` (the sign-up path) once wrote the built-ins'
    // nameKeys raw ('needs_a_human') while the handoff looks the hole up by
    // the hyphenated key the seed writes — every production handoff then
    // threw and the route answered 503. Build the workspace the way
    // sign-in does and prove the handoff over it.
    const signupAlert = createSignupAlertDouble();
    const signedUp = await ensureWorkspaceForUser(
      db,
      (
        await db
          .insert(user)
          .values(buildUser({ name: 'Nell Fields' }))
          .returning()
      )[0]!,
      { signupAlertEmulated: signupAlert },
    );

    const handed = await handVisitorToPerson(db, {
      organizationId: signedUp.id,
      visitorToken: 'visitor-signup-handoff',
    });
    expect(handed.phase).toBe('person');

    const rows = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, handed.conversationId));
    const holeRows = await db
      .select()
      .from(pigeonhole)
      .where(
        and(eq(pigeonhole.organizationId, signedUp.id), eq(pigeonhole.nameKey, 'needs-a-human')),
      );
    expect(holeRows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pigeonholeId: holeRows[0]!.id, status: 'needs_you' });
  });

  it('sends the email fallback once when the visitor left an address and closed the page (C-9)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'needs-a-human', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'Our export keeps failing',
    });
    expect(state.phase).toBe('person');

    await attachVisitorEmail(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      visitorToken: 'visitor-token-1',
      email: 'nell@fieldnote.example',
    });

    // No send before a person has replied.
    const emailDouble = createEmailDouble();
    const quiet = await emailFallbackIfClosed(
      db,
      { email: emailDouble },
      {
        organizationId: orgId,
        conversationId: state.conversationId,
        visitorToken: 'visitor-token-1',
      },
    );
    expect(quiet.sent).toBe(false);
    expect(emailDouble.outbox).toHaveLength(0);

    await moveConversationState(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      pigeonholeId: needsHumanId,
      status: 'needs_you',
    });
    await addMessage(db, {
      id: randomUUID(),
      conversationId: state.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Fixed in the latest release — try exporting again.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });

    const sent = await emailFallbackIfClosed(
      db,
      { email: emailDouble },
      {
        organizationId: orgId,
        conversationId: state.conversationId,
        visitorToken: 'visitor-token-1',
      },
    );
    expect(sent.sent).toBe(true);
    expect(emailDouble.outbox).toHaveLength(1);
    const sent_email = must(emailDouble.outbox[0], 'sent email');
    expect(sent_email.to).toBe('nell@fieldnote.example');
    expect(sent_email.subject).toBe('Your chat with Bird Seed');
    expect(sent_email.text).toContain('Fixed in the latest release');

    // pagehide can fire twice; the activity log holds the send.
    const again = await emailFallbackIfClosed(
      db,
      { email: emailDouble },
      {
        organizationId: orgId,
        conversationId: state.conversationId,
        visitorToken: 'visitor-token-1',
      },
    );
    expect(again.sent).toBe(false);
    expect(emailDouble.outbox).toHaveLength(1);
  });

  it('sends the fallback through the workspace Gmail when connected, never through Resend (E-2)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'needs-a-human', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-gmail',
      text: 'Our export keeps failing',
    });
    await attachVisitorEmail(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      visitorToken: 'visitor-token-gmail',
      email: 'nell@fieldnote.example',
    });
    await moveConversationState(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      pigeonholeId: needsHumanId,
      status: 'needs_you',
    });
    await addMessage(db, {
      id: randomUUID(),
      conversationId: state.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Fixed in the latest release — try exporting again.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });

    // A connected Gmail mailbox and a Resend adapter both on offer: the
    // reply must leave the workspace's own mailbox, and the adapter must
    // never be reached — this chat conversation has no Gmail thread, so
    // the send is threadless.
    const gmail = createGmailDouble({ supportAddress: 'support@birdseed.example' });
    const emailDouble = createEmailDouble();
    const result = await emailFallbackIfClosed(
      db,
      { gmail, email: emailDouble },
      {
        organizationId: orgId,
        conversationId: state.conversationId,
        visitorToken: 'visitor-token-gmail',
      },
    );

    expect(result.sent).toBe(true);
    expect(emailDouble.outbox).toHaveLength(0);
    expect(gmail.outbox).toHaveLength(1);
    const sent = must(gmail.outbox[0], 'sent Gmail reply');
    expect(sent.to).toBe('nell@fieldnote.example');
    expect(sent.subject).toBe('Your chat with Bird Seed');
    expect(sent.text).toContain('Fixed in the latest release');
    expect(sent.threadId).toBe('');
  });

  it('two racing pagehide calls send the fallback once, not twice (A-17)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'needs-a-human', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-race',
      text: 'Our export keeps failing',
    });
    await attachVisitorEmail(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      visitorToken: 'visitor-token-race',
      email: 'nell@fieldnote.example',
    });
    await moveConversationState(db, {
      organizationId: orgId,
      conversationId: state.conversationId,
      pigeonholeId: needsHumanId,
      status: 'needs_you',
    });
    await addMessage(db, {
      id: randomUUID(),
      conversationId: state.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Fixed in the latest release — try exporting again.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });

    // The old code's check-then-record let two racing pagehide calls both
    // pass the check. Now both run concurrently: the row lock serializes
    // them, and the loser reads the sent marker and stands down.
    const emailDouble = createEmailDouble();
    const [first, second] = await Promise.all([
      emailFallbackIfClosed(
        db,
        { email: emailDouble },
        {
          organizationId: orgId,
          conversationId: state.conversationId,
          visitorToken: 'visitor-token-race',
        },
      ),
      emailFallbackIfClosed(
        db,
        { email: emailDouble },
        {
          organizationId: orgId,
          conversationId: state.conversationId,
          visitorToken: 'visitor-token-race',
        },
      ),
    ]);
    const sends = Number(first.sent) + Number(second.sent);
    expect(sends).toBe(1);
    expect(emailDouble.outbox).toHaveLength(1);
  });

  it('does not send the fallback while the visitor only gave the synthetic address', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'needs-a-human', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-1',
      text: 'Our export keeps failing',
    });
    await addMessage(db, {
      id: randomUUID(),
      conversationId: state.conversationId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: 'Fixed in the latest release.',
      sentByType: 'user',
      sentByUserId: wrenId,
    });
    const emailDouble = createEmailDouble();
    const result = await emailFallbackIfClosed(
      db,
      { email: emailDouble },
      {
        organizationId: orgId,
        conversationId: state.conversationId,
        visitorToken: 'visitor-token-1',
      },
    );
    expect(result.sent).toBe(false);
    expect(emailDouble.outbox).toHaveLength(0);
  });

  it('hands a price question to a person instead of answering it (AL-3, W-29)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-w29',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('ami');

    // The follow-up asks about money: the W-29 rule binds the chat path
    // exactly as it binds email intake — no ungated answer, a handoff
    // whose reason names the rule, and no draft Ami wrote.
    const after = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-w29',
      text: 'What does a renewal cost? And can you refund the last invoice?',
    });
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(needsHumanId);
    expect(row?.handoffReason).toBe('contract_question');
    expect(after.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.',
    });
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(0);

    // The note names the rule it tripped, and the facts carry the
    // visitor's words (retest defect 2) — not the subject again.
    const note = await getHandoffForConversation(db, orgId, state.conversationId);
    expect(note?.theRule).toContain('prices, contracts, or legal matters');
    expect(note?.theFacts).toContain('renewal cost');
  });

  it('at Send, answers from the full thread and its facts, writing no draft row (AL-3, W-32)', async () => {
    const ami = createAmiDouble({
      sorting: { pigeonholeId: 'how-to', confidence: 95 },
      facts: [{ provider: 'stripe', summary: 'Plan: Studio, 2 seats, $24.99 a month.' }],
    });
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-send-records',
      text: 'How do I import my seed catalog?',
    });
    expect(state.phase).toBe('ami');

    // The gate set ran (paused, floor, handoff rule, autonomy) and the
    // draft step saw the full thread with the lookup's facts (W-4, W-22):
    // the reply is the grounded draft the double wrote, posted straight
    // to the chat.
    expect(state.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Here is a starting point for your reply.',
    });

    // No draft row: W-32's one-sent-draft-per-conversation index reserves
    // 'sent' for the dispatch pipeline, so the chat's send-alone path
    // posts the message directly (the decision-record side is the
    // send-dispatch task's, todo_MS0BdZ0F).
    const drafts = await db.select().from(amiDraft);
    expect(drafts).toHaveLength(0);

    // The thread stays in its sorted hole, unhandoffed.
    const row = await getConversation(db, orgId, state.conversationId);
    expect(row?.pigeonholeId).toBe(howToId);
    expect(row?.handoffReason).toBeNull();
  });

  // todo_HNmdtJkX (the Dec 10 production finding): the chat's send-alone
  // path posts the message straight to the thread and used to leave any
  // pending draft untouched — a draft drafted for the same question kept
  // its Approve-and-send control after the words had already gone out, one
  // approval away from a second send to the visitor.
  it('a Send-alone chat reply consumes the pending draft carrying identical words (todo_HNmdtJkX)', async () => {
    const words = 'I do not know this one; a person on the team can help.';
    const ami = createAmiDouble({
      sorting: { pigeonholeId: 'how-to', confidence: 95 },
      draftText: words,
    });
    // First message on a Draft-only hole: the words wait as a draft.
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-stale-draft',
      text: 'hi how do i sign up',
    });
    const pending = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ status: 'draft', body: words, senderType: 'ami' });

    // The hole moves to Send; the visitor repeats the question; Ami answers
    // alone in the chat with the same words.
    await db.update(pigeonhole).set({ autonomy: 'send' }).where(eq(pigeonhole.id, howToId));
    const after = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-stale-draft',
      text: 'hi, how do i sign up?',
    });
    expect(after.messages.at(-1)).toMatchObject({ role: 'ami', body: words });

    // The stale copy reads sent — never approve-able again — and the row
    // chip says the reply went out, not that a draft waits.
    const consumed = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(consumed).toHaveLength(1);
    expect(consumed[0]).toMatchObject({ status: 'sent', body: words });
    expect(consumed[0]?.sentAt).not.toBeNull();

    const inboxRows = await listInboxRows(db, orgId);
    const thisRow = inboxRows.find((inboxRow) => inboxRow.id === state.conversationId);
    expect(thisRow?.chip).toBe('Sent by Ami');
  });

  it('a Send-alone chat reply leaves a draft with different words pending (todo_HNmdtJkX)', async () => {
    const ami = createAmiDouble({
      sorting: { pigeonholeId: 'how-to', confidence: 95 },
      draftText: 'Here is a starting point for your reply.',
    });
    await db.update(pigeonhole).set({ autonomy: 'draft_only' }).where(eq(pigeonhole.id, howToId));
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-different-draft',
      text: 'How do I import my seed catalog?',
    });
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(drafts).toHaveLength(1);
    // The person edited the draft: its words are no longer the words the
    // send-alone path will post. Ami's own send must not consume a reply
    // only the person has seen — the draft stays theirs to send or drop.
    await db
      .update(amiDraft)
      .set({ body: 'A different reply entirely, edited by the person.' })
      .where(eq(amiDraft.id, must(drafts[0], 'draft').id));

    await db.update(pigeonhole).set({ autonomy: 'send' }).where(eq(pigeonhole.id, howToId));
    const after = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-different-draft',
      text: 'And how do I export it?',
    });
    expect(after.messages.at(-1)).toMatchObject({
      role: 'ami',
      body: 'Here is a starting point for your reply.',
    });

    const kept = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({
      status: 'draft',
      body: 'A different reply entirely, edited by the person.',
    });
  });

  it('approving at Ask first leaves one pending copy, never two (todo_HNmdtJkX)', async () => {
    const ami = createAmiDouble({
      sorting: { pigeonholeId: 'how-to', confidence: 95 },
      draftText: 'Here is a starting point for your reply.',
    });
    await db.update(pigeonhole).set({ autonomy: 'ask_first' }).where(eq(pigeonhole.id, howToId));
    const state = await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-ask-first',
      text: 'How do I import my seed catalog?',
    });
    // A second visitor message supersedes the first draft: the older one is
    // set aside, so exactly one active draft ever waits for a person.
    await sendVisitorMessage(db, ami, {
      organizationId: orgId,
      visitorToken: 'visitor-token-ask-first',
      text: 'And how do I export it?',
    });
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(drafts).toHaveLength(2);
    expect(drafts.map((draft) => draft.status).sort()).toEqual(['draft', 'set_aside']);

    // Approving the active draft sends that one copy: no second pending
    // copy of the same words may remain behind it.
    const active = must(
      drafts.find((draft) => draft.status === 'draft'),
      'active draft',
    );
    const outcome = await approveDraftForSend(db, {
      organizationId: orgId,
      draftId: active.id,
      approvedById: wrenId,
      refundApproved: false,
    });
    expect(outcome).toBe('pending');
    const after = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, state.conversationId));
    expect(after.map((draft) => draft.status).sort()).toEqual(['pending_send', 'set_aside']);
  });
  /**
   * The site-visitor draft (todo_veA3nV4z, the Dec 10 owner walk): the
   * widget's answering path speaks to a visitor on the public site and
   * carries the hosted knowledge whose scope the deployment owns.
   */
  describe('the site-widget draft (todo_veA3nV4z)', () => {
    afterEach(() => setVisitorKnowledgeScopeForTests(undefined));

    it('answers as a site visitor, not a workspace member (NA-4)', async () => {
      const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
      await sendVisitorMessage(db, ami, {
        organizationId: orgId,
        visitorToken: 'visitor-token-na4',
        text: "what's a pigeonhole?",
      });
      expect(ami.lastDraftAudience()).toBe('site_visitor');
    });

    it('carries the hosted sign-up fact where the deployment is the hosted product (NA-1)', async () => {
      setVisitorKnowledgeScopeForTests({ appEnv: 'production', siteWidgetKey: 'hosted-key' });
      const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
      await sendVisitorMessage(db, ami, {
        organizationId: orgId,
        visitorToken: 'visitor-token-na1',
        text: 'hi how do i sign up',
      });
      expect(ami.lastDraftVisitorKnowledge()?.join('\n')).toContain('trypigeon.app/sign-in');
    });

    it('carries no hosted fact on a self-hoster’s deployment (the honest scope, NA-1)', async () => {
      setVisitorKnowledgeScopeForTests({ appEnv: 'production' });
      const ami = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 95 } });
      await sendVisitorMessage(db, ami, {
        organizationId: orgId,
        visitorToken: 'visitor-token-na1-self',
        text: 'hi how do i sign up',
      });
      expect(ami.lastDraftVisitorKnowledge()).toEqual([]);
    });
  });
});
