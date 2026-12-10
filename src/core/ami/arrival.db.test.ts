/**
 * The obedience regressions (T6 walk, 2026-12-09): Ami must obey its
 * controls from the next message on. Each test reproduces a checker
 * finding against a real (PGlite) database and fails without its fix:
 *
 * - W-44: a house rule added mid-day binds the very next draft.
 * - W-45: an edited pigeonhole description reaches the next sort.
 * - W-46: a new autonomy level acts on the next message.
 * - W-42: person actions in the log carry who acted.
 * - W-41: the Ami screen stats reflect real counts, anchored to the
 *   latest day Ami worked — not dragged to zeros by later bookkeeping.
 * - W-44 (honesty): a model outage is its own Ask-Ami outcome, never
 *   dressed up as "That can't be done now".
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { intakeEmail } from '@/core/conversations/email-intake';
import { answerUnsortedConversations, askAmiOutcome } from '@/core/ami/answer';
import { addHouseRule, setPigeonholeAutonomy, editPigeonhole } from '@/core/ami/settings';
import { getAmiDayStats } from '@/data-access/ami';
import { createLoopIn } from '@/data-access/inbox';
import { createAmiDouble } from '@/emulated/ami-double';
import { createGatewayAmiModel } from '@/integrations/ami/gateway';
import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  activityLog,
  amiDraft,
  conversation,
  connector,
  customer,
  handoff,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`${what} missing`);
  return value;
}

describe('Ami obeys its controls from the next message (T6 regressions)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let wrenId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    const orgRows = await db
      .insert(organization)
      .values(
        buildOrganization({
          supportAddress: 'support@birdseed.example',
          // The leash (W-9/W-10): Ami works only after setup released it.
          setupFinishedAt: new Date('2026-12-01T09:00:00Z'),
        }),
      )
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    const holeRows = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          sortOrder: 0,
          autonomy: 'ask_first',
        }),
      )
      .returning();
    holeId = must(holeRows[0], 'pigeonhole').id;

    const wrenRows = await db
      .insert(user)
      .values({ id: 'usr-wren', name: 'Wren Castellanos', email: 'wren@birdseed.example' })
      .returning();
    wrenId = must(wrenRows[0], 'user').id;

    await db.insert(connector).values({
      id: 'cnx-gmail-birdseed',
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'support@birdseed.example',
    });
  });

  function emailEvent(overrides: Partial<Parameters<typeof intakeEmail>[1]> = {}) {
    return {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'How do I invite a teammate?',
      body: 'Can my teammate see the inbox too?',
      messageId: `m-${Math.random().toString(36).slice(2)}`,
      receivedAt: new Date('2026-12-08T10:00:00Z').toISOString(),
      ...overrides,
    };
  }

  it('W-44: a rule added mid-day binds the very next draft', async () => {
    await addHouseRule(db, {
      organizationId: orgId,
      userId: wrenId,
      text: 'Always mention the docs link in replies about invites.',
    });

    const ami = createAmiDouble({
      sorting: { pigeonholeId: holeId, confidence: 95 },
      draftText: 'Here is the docs link: https://pigeon.app/docs',
    });
    const result = await intakeEmail(db, emailEvent(), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    // The rule reached the model on the next message after it was added.
    expect(ami.lastDraftHouseRules()).toContain(
      'Always mention the docs link in replies about invites.',
    );
    // And the draft was written (the checker saw none).
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, result.conversationId));
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.body).toContain('docs link');
  });

  it('W-45: an edited description reaches the next sort', async () => {
    await editPigeonhole(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      name: 'How-to',
      description: 'Billing questions and invoice issues belong here.',
      goesTo: null,
      autonomy: 'ask_first',
      userId: wrenId,
    });

    // The real gateway adapter with an offline fetch: capture the system
    // prompt the sort sends, so the test proves the CURRENT description —
    // the one that says billing goes here — rode the next sort.
    let prompt = '';
    const ami = createGatewayAmiModel(
      {
        apiKey: 'test-key',
        model: 'test-model',
        pigeonholes: [
          {
            id: holeId,
            name: 'How-to',
            description: 'Billing questions and invoice issues belong here.',
          },
        ],
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body));
          // Keep the sort prompt only — the draft call overwrites `prompt`
          // otherwise, and its system message never carries descriptions.
          if (String(body.messages[0].content).startsWith('You triage customer email')) {
            prompt = body.messages[0].content;
          }
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: `{"pigeonholeId": ${JSON.stringify(holeId)}, "confidence": 92}`,
                  },
                },
              ],
            }),
            { status: 200 },
          );
        },
      },
      'emulated',
    );

    const result = await intakeEmail(db, emailEvent({ subject: 'I was charged twice' }), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    expect(prompt).toContain('Billing questions and invoice issues belong here.');
    const conv = must(
      (
        await db
          .select()
          .from(conversation)
          .where(eq(conversation.id, result.conversationId))
          .limit(1)
      )[0],
      'conversation',
    );
    // Sorted on arrival by the description-informed model, not left unsorted.
    expect(conv.pigeonholeId).toBe(holeId);
    expect(conv.sortConfidence).toBe(92);
  });

  it("W-46: the destination hole's autonomy acts on the arriving message", async () => {
    // The message is sorted across holes: it starts under a hole that lets
    // Ami work, and the sort lands it in a hole at Never Ami. The level
    // that must decide the draft is the destination's — the pre-sort row's
    // level decided nothing about this message (the checker's W-46 finding).
    const [shooedRows] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Invoices',
          nameKey: 'invoices',
          description: 'Charges and invoices.',
          sortOrder: 1,
          autonomy: 'never',
        }),
      )
      .returning();
    const shooedId = must(shooedRows, 'pigeonhole').id;

    const ami = createAmiDouble({
      sorting: { pigeonholeId: shooedId, confidence: 95 },
      draftText: 'Here is the docs link: https://pigeon.app/docs',
    });
    const result = await intakeEmail(db, emailEvent(), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    // Sorted into the destination…
    const conv = must(
      (await db.select().from(conversation).where(eq(conversation.id, result.conversationId)))[0],
      'conversation',
    );
    expect(conv.pigeonholeId).toBe(shooedId);
    // …and the destination's Never Ami wrote no draft.
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, result.conversationId));
    expect(drafts).toHaveLength(0);
  });

  it("W-46: a new autonomy level acts on the next message", async () => {
    await setPigeonholeAutonomy(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      pigeonholeName: 'How-to',
      level: 'send',
      userId: wrenId,
    });

    const ami = createAmiDouble({
      sorting: { pigeonholeId: holeId, confidence: 95 },
    });
    const result = await intakeEmail(db, emailEvent(), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    // At Send, the next message's draft is already sending — no person
    // tapped anything first (W-28). The checker could not observe this.
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, result.conversationId));
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.status).toBe('pending_send');

    // And the reverse: back at Draft only, the next message's draft waits
    // for a person again — no pending_send (Never Ami is a reserved level,
    // W-48, so Draft only is the level the tune screen can return to).
    await setPigeonholeAutonomy(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      pigeonholeName: 'How-to',
      level: 'draft_only',
      userId: wrenId,
    });
    const second = await intakeEmail(db, emailEvent({ subject: 'One more question' }), ami);
    expect(second).toMatchObject({ ok: true, created: true });
    if (!second.ok) return;
    const secondDrafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, second.conversationId));
    expect(secondDrafts).toHaveLength(1);
    expect(secondDrafts[0]?.status).toBe('draft');
  });

  it("#247: a reserved hole with a legacy stored 'draft_only' gets no draft", async () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the stored-level read let Ami
    // draft there. The slug — not the stored level — must close the gate.
    const [reservedRows] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          description: 'Contracts, legal questions, or anyone upset twice.',
          sortOrder: 1,
          autonomy: 'draft_only',
        }),
      )
      .returning();
    const reservedId = must(reservedRows, 'pigeonhole').id;

    const ami = createAmiDouble({
      sorting: { pigeonholeId: reservedId, confidence: 95 },
      draftText: 'Here is the docs link: https://pigeon.app/docs',
    });
    const result = await intakeEmail(db, emailEvent(), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    // Sorted into the reserved hole…
    const conv = must(
      (await db.select().from(conversation).where(eq(conversation.id, result.conversationId)))[0],
      'conversation',
    );
    expect(conv.pigeonholeId).toBe(reservedId);
    // …and no draft was written, whatever the stored level says.
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, result.conversationId));
    expect(drafts).toHaveLength(0);
  });

  it('W-42: a person action in the log carries who acted', async () => {
    const convRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-loop-test',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: must(
          (
            await db
              .insert(customer)
              .values({
                id: 'cus-nell',
                organizationId: orgId,
                name: 'Nell Abara',
                email: 'nell@fieldnote.example',
              })
              .returning()
          )[0],
          'customer',
        ).id,
        subject: 'Contract question',
      })
      .returning();
    const conversationId = must(convRows[0], 'conversation').id;

    await createLoopIn(db, {
      organizationId: orgId,
      conversationId,
      loopedInUserId: wrenId,
      actorUserId: wrenId,
    });

    // The writer: the actor kind is 'user' and the id rides actorUserId —
    // the checker saw the user's id wearing the kind's clothes. The view
    // side (the headline naming Wren) is pinned in features/ami/view.test.ts,
    // W-42's attribution case.
    const entries = await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.conversationId, conversationId));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.actorType).toBe('user');
    expect(entries[0]?.actorUserId).toBe(wrenId);
  });

  it('W-41: the stats reflect real counts on the day Ami worked', async () => {
    const nellId = must(
      (
        await db
          .insert(customer)
          .values({
            id: 'cus-nell',
            organizationId: orgId,
            name: 'Nell Abara',
            email: 'nell@fieldnote.example',
          })
          .returning()
      )[0],
      'customer',
    ).id;
    const day = (hour: number, minute = 0) =>
      new Date(
        `2026-12-08T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`,
      );

    // One conversation answered alone (Ami sent, nobody approved).
    const aloneRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-alone',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Alone',
        createdAt: day(9),
      })
      .returning();
    await db.insert(message).values({
      id: 'msg-alone',
      conversationId: must(aloneRows[0], 'alone conversation').id,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'gmail',
      body: 'Answered alone.',
      sentByType: 'ami',
      createdAt: day(9, 2),
    });

    // One draft waiting for a person, one approved-then-sent.
    const waitingRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-waiting',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Waiting',
        createdAt: day(10),
      })
      .returning();
    await db.insert(amiDraft).values({
      id: 'draft-waiting',
      conversationId: must(waitingRows[0], 'waiting conversation').id,
      body: 'Waiting draft.',
      status: 'draft',
      senderType: 'ami',
      createdAt: day(10, 1),
    });
    const approvedRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-approved',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Approved',
        createdAt: day(11),
      })
      .returning();
    await db.insert(amiDraft).values({
      id: 'draft-approved',
      conversationId: must(approvedRows[0], 'approved conversation').id,
      body: 'Approved draft.',
      status: 'sent',
      senderType: 'ami',
      approvedById: wrenId,
      sentAt: day(11, 2),
      createdAt: day(11, 1),
    });

    // One handoff that day.
    const handedRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-handed',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Legal',
        handoffReason: 'legal_and_security',
        createdAt: day(12),
      })
      .returning();
    await db.insert(handoff).values({
      id: 'hnd-legal',
      conversationId: must(handedRows[0], 'handed conversation').id,
      organizationId: orgId,
      theRule: 'Legal goes to a person.',
      theFacts: 'The facts.',
      createdAt: day(12),
    });

    // W-8: a handoff's holding reply is a handoff, not an answer. The
    // handoff carries the reply's words and the Ami message says them; the
    // two inserts' timestamps can drift apart (the pipeline writes the
    // message and the note in separate statements), so the bodies pair.
    const holdingRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-holding',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Holding',
        handoffReason: 'ami_stepped_back',
        createdAt: day(13),
      })
      .returning();
    await db.insert(handoff).values({
      id: 'hnd-holding',
      conversationId: must(holdingRows[0], 'holding conversation').id,
      organizationId: orgId,
      theRule: 'Ami promised a person would follow up.',
      theFacts: 'The facts.',
      holdingReplySentAt: day(13, 1),
      holdingReplyBody: 'A person will answer here today.',
      createdAt: day(13),
    });
    await db.insert(message).values({
      id: 'msg-holding',
      conversationId: must(holdingRows[0], 'holding conversation').id,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'gmail',
      body: 'A person will answer here today.',
      sentByType: 'ami',
      // Two minutes after arrival, like every reply in this day's set —
      // the typical-first-reply mean must not move.
      createdAt: day(13, 2),
    });

    const stats = await getAmiDayStats(db, orgId, new Date('2026-12-09T12:00:00Z'));
    // The holding reply raises handedOff (2), never answeredAlone (still 1).
    expect(stats.answeredAlone).toBe(1);
    expect(stats.drafted).toBe(2);
    expect(stats.handedOff).toBe(2);
    // The anchor is the latest day Ami worked, not today's zeros.
    expect(stats.anchorDay.toISOString().slice(0, 10)).toBe('2026-12-08');
    expect(stats.firstReplyMinutes).toBe(2);
  });

  it('AL-5: an approved send counts under drafted, not answered-alone', async () => {
    // The counting half of AL-5: an approved send is a person's answer
    // Ami wrote — its message row carries approvedByUserId, so the
    // answered-alone count skips it and the drafted count holds it.
    const nellId = must(
      (
        await db
          .insert(customer)
          .values({
            id: 'cus-nell-al5',
            organizationId: orgId,
            name: 'Nell Abara',
            email: 'nell-al5@fieldnote.example',
          })
          .returning()
      )[0],
      'customer',
    ).id;
    const convRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-al5',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Approved send',
        createdAt: new Date('2026-12-08T09:00:00Z'),
      })
      .returning();
    const convId = must(convRows[0], 'conversation').id;
    await db.insert(amiDraft).values({
      id: 'draft-al5',
      conversationId: convId,
      body: 'The approved draft.',
      status: 'sent',
      senderType: 'ami',
      approvedById: wrenId,
      sentAt: new Date('2026-12-08T09:02:00Z'),
      createdAt: new Date('2026-12-08T09:01:00Z'),
    });
    await db.insert(message).values({
      id: 'msg-al5',
      conversationId: convId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'gmail',
      body: 'Sent after Wren approved.',
      sentByType: 'ami',
      approvedByUserId: wrenId,
      createdAt: new Date('2026-12-08T09:02:00Z'),
    });

    const stats = await getAmiDayStats(db, orgId, new Date('2026-12-09T12:00:00Z'));
    expect(stats.answeredAlone).toBe(0);
    expect(stats.drafted).toBe(1);
  });

  it('A-13: a holding line does not count as answered alone', async () => {
    // The Ami page's "answered alone" must not read Ami's handoff holding
    // line as an answer: the line promises a person, so a day of holding
    // replies is a day of owed replies, not answered conversations. The
    // writer stamps the message and the handoff with two separate
    // new Date() calls (visitor.ts fileHoldingReply), so the pairing is
    // by the handoff's stored copy, with the timestamps differing here.
    const nellId = must(
      (
        await db
          .insert(customer)
          .values({
            id: 'cus-nell-holding',
            organizationId: orgId,
            name: 'Nell Abara',
            email: 'nell-holding@fieldnote.example',
          })
          .returning()
      )[0],
      'customer',
    ).id;
    const convRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-holding-stat',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Holding only',
        createdAt: new Date('2026-12-08T09:00:00Z'),
      })
      .returning();
    const convId = must(convRows[0], 'conversation').id;
    const holdingBody = 'Of course — I have passed this to the team.';
    await db.insert(message).values({
      id: 'msg-holding-stat',
      conversationId: convId,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'chat',
      body: holdingBody,
      sentByType: 'ami',
      createdAt: new Date('2026-12-08T09:02:00Z'),
    });
    await db.insert(handoff).values({
      id: 'hnd-holding-stat',
      conversationId: convId,
      organizationId: orgId,
      theRule: 'Ami promised a person would follow up; a person owes the reply.',
      theFacts: 'The subject.',
      holdingReplySentAt: new Date('2026-12-08T09:02:00.250Z'),
      holdingReplyBody: holdingBody,
    });

    const stats = await getAmiDayStats(db, orgId, new Date('2026-12-09T12:00:00Z'));
    expect(stats.answeredAlone).toBe(0);
  });

  it('W-41: later bookkeeping does not drag the stats to a zero day', async () => {
    // Ami worked on the 8th; on the 9th a person added a rule. The
    // checker's zeros came from the anchor following that bookkeeping.
    const nellId = must(
      (
        await db
          .insert(customer)
          .values({
            id: 'cus-nell',
            organizationId: orgId,
            name: 'Nell Abara',
            email: 'nell@fieldnote.example',
          })
          .returning()
      )[0],
      'customer',
    ).id;
    const workRows = await db
      .insert(conversation)
      .values({
        id: 'cnv-work',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: nellId,
        subject: 'Work',
        createdAt: new Date('2026-12-08T09:00:00Z'),
      })
      .returning();
    await db.insert(message).values({
      id: 'msg-work',
      conversationId: must(workRows[0], 'work conversation').id,
      organizationId: orgId,
      direction: 'outgoing',
      channel: 'gmail',
      body: 'Answered.',
      sentByType: 'ami',
      createdAt: new Date('2026-12-08T09:02:00Z'),
    });
    await addHouseRule(db, {
      organizationId: orgId,
      userId: wrenId,
      text: 'A rule added the next day.',
    });
    const ruleEntries = await db.select().from(activityLog).where(eq(activityLog.action, 'edited'));
    expect(ruleEntries).toHaveLength(1);

    const stats = await getAmiDayStats(db, orgId, new Date('2026-12-09T12:00:00Z'));
    expect(stats.answeredAlone).toBe(1);
    expect(stats.anchorDay.toISOString().slice(0, 10)).toBe('2026-12-08');
  });

  it('W-44: the Ask-Ami error path is honest about a model outage', () => {
    // A model outage is its own outcome, never "That can't be done now".
    expect(askAmiOutcome({ ok: false, reason: 'model_down' })).toBe('model_down');
    // A missing conversation stays not-found; refusals stay the conflict card.
    expect(askAmiOutcome({ ok: false, reason: 'missing' })).toBe('not_found');
    expect(askAmiOutcome({ ok: true, outcome: 'skipped' })).toBe('cant_be_done');
    expect(askAmiOutcome({ ok: true, outcome: 'no_draft' })).toBe('cant_be_done');
    expect(askAmiOutcome({ ok: true, outcome: 'drafted' })).toBe('ok');
    expect(askAmiOutcome({ ok: true, outcome: 'sent_alone' })).toBe('ok');
  });

  it('the catch-up cron still re-runs unsorted conversations (W-33)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const result = await intakeEmail(db, emailEvent(), ami);
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;
    // The arrival already sorted it; a catch-up sweep finds nothing left.
    const sweep = await answerUnsortedConversations(db, ami, orgId);
    expect(sweep.sorted).toBe(0);
  });
});
