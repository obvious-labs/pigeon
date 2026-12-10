/**
 * The Bird Seed builder's conversation domains (Q-6): the drawn
 * conversations, the shooed fill, the How-to fill, the day's
 * approved-and-done work, the completed handoffs and the customer
 * history, plus the inbox tables' write-out. Split out of seedWorkspace.ts
 * per the audit's oversized-modules table; each section body is the
 * builder's original lines, verbatim, over the shared seed context.
 */
import type { AnyDb } from '@/data-access/types';
import {
  conversation,
  customer,
  message,
  amiDraft,
  amiFact,
  amiDecision,
  handoff,
} from '@/db/schema/inbox';
import { CONVERSATIONS, type PigeonholeKey } from './data';
import {
  at,
  snoozeAt,
  generatedName,
  pickEvery,
  firstName,
  onDay,
  ORGANIZATION_ID,
} from './helpers';
import type { SeedContext } from './context';

/** Section 1: the drawn conversations, exactly as the prototypes show them. */
export function seedDrawnConversations(ctx: SeedContext): void {
  const {
    messageRows,
    draftRows,
    factRows,
    decisionRows,
    handoffRows,
    activityRows,
    ensureCustomer,
    buildConversation,
    addIncoming,
  } = ctx;
  // 1. The drawn conversations, exactly as the prototypes show them.
  for (const spec of CONVERSATIONS) {
    const status = spec.status ?? 'needs_you';
    const arrival = at(spec.at);
    const customerId = ensureCustomer({
      name: spec.name,
      company: spec.company,
      email: spec.email,
      plan: spec.plan,
      seats: spec.seats,
      rating: spec.rating,
      connected: spec.connected,
      since: spec.since,
      renews: spec.renews,
      firstAt: arrival,
    }).id;
    const lastMessageAt = spec.reply ? at(spec.reply.at) : arrival;
    buildConversation({
      id: spec.id,
      hole: spec.hole,
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status,
      conf: spec.conf ?? null,
      sortAlternative: spec.sortAlternative ?? null,
      snoozedUntil: spec.snoozedUntil ? snoozeAt(spec.snoozedUntil, new Date()) : null,
      lastMessageAt,
      handoffReason: spec.handoff?.reason ?? null,
    });
    addIncoming(spec.id, spec.body, arrival, spec.externalThreadId);

    // Ami's draft. Sent replies get a sent draft (W-32: sent once); the six
    // the prototypes count stay waiting for a person (W-12).
    const reply = spec.reply;
    if (reply?.by === 'ami') {
      draftRows.push({
        id: `draft-${spec.id}`,
        conversationId: spec.id,
        body: reply.body,
        status: 'sent',
        sentAt: at(reply.at),
        createdAt: new Date(arrival.getTime() + 60 * 1000),
      });
      decisionRows.push({
        id: `dec-${spec.id}`,
        draftId: `draft-${spec.id}`,
        autonomy: 'send',
        confidence: spec.conf ?? 90,
        actedOn: 'sent_alone',
        createdAt: at(reply.at),
      });
      messageRows.push({
        id: `msg-${spec.id}-out`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply.body,
        sentByType: 'ami',
        createdAt: at(reply.at),
      });
      activityRows.push({
        id: `act-${spec.id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'sent',
        actorType: 'ami',
        createdAt: at(reply.at),
      });
    }
    if (reply?.by === 'wren') {
      messageRows.push({
        id: `msg-${spec.id}-out`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply.body,
        sentByType: 'user',
        sentByUserId: 'usr-wren',
        createdAt: at(reply.at),
      });
      activityRows.push({
        id: `act-${spec.id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'sent',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: at(reply.at),
      });
    }
    if (spec.draft) {
      draftRows.push({
        id: `draft-${spec.id}`,
        conversationId: spec.id,
        body: spec.draft.body,
        refundAmountCents: spec.draft.refundCents ?? null,
        status: 'draft',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
      decisionRows.push({
        id: `dec-${spec.id}`,
        draftId: `draft-${spec.id}`,
        autonomy: 'ask_first',
        confidence: spec.conf ?? 90,
        actedOn: 'asked_first',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
      activityRows.push({
        id: `act-${spec.id}-drafted`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'drafted',
        actorType: 'ami',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
    }
    if (spec.handoff) {
      handoffRows.push({
        id: `hand-${spec.id}`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        theRule: spec.handoff.rule,
        theFacts: spec.handoff.facts,
        worthKnowing: spec.handoff.worth ?? null,
        holdingReplySentAt: at(spec.handoff.holdingAt),
        holdingReplyBody: spec.handoff.holdingBody,
        // W-38: the suggested teammate rides the handoff note ("Marisol,
        // suggested by Ami"); the loop-in act itself stays a person's move,
        // so the seed leaves conversation_loop_in empty.
        suggestedUserId: spec.loopIn ? `usr-${spec.loopIn}` : null,
        createdAt: arrival,
      });
      activityRows.push({
        id: `act-${spec.id}-handed-off`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'handed_off',
        actorType: 'ami',
        createdAt: arrival,
      });
      // Every handoff sends the holding reply exactly once (W-40): the
      // spec's holdingAt and holdingBody are required, so no handoff can
      // land in Needs a human without one.
      messageRows.push({
        id: `msg-${spec.id}-holding`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: spec.handoff.holdingBody,
        sentByType: 'ami',
        isHoldingReply: true,
        createdAt: at(spec.handoff.holdingAt),
      });
    }
  }

  // Nell's draft facts (W-22): what Ami checked before writing a word,
  // worded as the prototype's evidence card writes them (answer.html).
  factRows.push(
    {
      id: 'fact-nell-duplicate',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'stripe',
      text: 'Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.',
    },
    {
      id: 'fact-nell-refund-policy',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'notion',
      text: 'Refund policy page: duplicate charges are refunded in full, no approval needed under $200.',
    },
    {
      id: 'fact-nell-history',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'gmail',
      text: 'No earlier billing problems. Customer since March 2025.',
    },
  );
}

/** Section 3: the 64 shooed spam and cold pitches (W-13). */
export function seedShooed(ctx: SeedContext): void {
  const { ensureCustomer, buildConversation, addIncoming } = ctx;
  // 3. Shooed (W-13): 64 spam and cold pitches that never reached a person.
  const SHOOED_SUBJECTS = [
    'Partner with us for growth',
    'Quick question about your SEO',
    'Boost your productivity by 300 percent',
    'Exclusive lead generation offer',
    'We build apps for startups like yours',
    'Re: your website traffic',
    'Grow your audience fast',
    'A tool every founder needs',
  ];
  for (let i = 0; i < 64; i++) {
    const name = generatedName(100 + i);
    const base = pickEvery(SHOOED_SUBJECTS, i);
    const suffix = Math.floor(i / SHOOED_SUBJECTS.length);
    const subject = suffix === 0 ? base : `${base} (${suffix + 1})`;
    const body = `${subject}. Reply and I will tell you more about what we do.`;
    const arrival = onDay('2026-12-06', 6 + (i % 12), (i * 7) % 60);
    const customerId = ensureCustomer({ name, firstAt: arrival }).id;
    buildConversation({
      id: `cnv-shooed-${i + 1}`,
      hole: 'shooed',
      customerId,
      subject,
      body,
      at: arrival,
      status: 'needs_you',
      conf: 96 + (i % 4),
      snoozedUntil: null,
      lastMessageAt: arrival,
    });
    addIncoming(`cnv-shooed-${i + 1}`, body, arrival);
  }
}

/** Section 4: the three How-to fill rows (W-12: How-to 23). */
export function seedHowToFill(ctx: SeedContext): void {
  const { ensureCustomer, buildConversation, addIncoming } = ctx;
  // 4. The three How-to fill rows (W-12: How-to 23): simple questions Ami
  // is holding a draft for, from customers not drawn elsewhere.
  const HOW_TO_FILL = [
    {
      name: 'Ines Fontaine',
      subject: 'Renaming our workspace',
      body: 'How do we rename our workspace to match our new company name?',
      at: '2026-12-08T08:50:00Z',
    },
    {
      name: 'Peter Nakanishi',
      subject: 'Changing my password',
      body: 'I lost my password reset email. How do I change my password?',
      at: '2026-12-08T08:12:00Z',
    },
    {
      name: 'Rosa Brinkmann',
      subject: 'Adding a second support address',
      body: 'Can we route a second support address into the same workspace?',
      at: '2026-12-07T17:05:00Z',
    },
  ];
  for (const h of HOW_TO_FILL) {
    const arrival = at(h.at);
    const customerId = ensureCustomer({ name: h.name, firstAt: arrival }).id;
    buildConversation({
      id: `cnv-howto-fill-${h.name.split(' ')[0]?.toLowerCase()}`,
      hole: 'how_to',
      customerId,
      subject: h.subject,
      body: h.body,
      at: arrival,
      status: 'needs_you',
      conf: 92,
      snoozedUntil: null,
      lastMessageAt: arrival,
    });
    addIncoming(`cnv-howto-fill-${h.name.split(' ')[0]?.toLowerCase()}`, h.body, arrival);
  }
}

/** Section 4b: the day's approved-and-done work (W-41). */
export function seedApprovedDone(ctx: SeedContext): void {
  const {
    draftRows,
    decisionRows,
    messageRows,
    activityRows,
    ensureCustomer,
    buildConversation,
    addIncoming,
  } = ctx;
  // 4b. The day's approved-and-done work (W-41): the stats' story needs
  // sends Ami wrote and a person approved (14 drafted = 6 waiting + 8 of
  // these) and handoffs Ami passed over that finished (6 handed = 2 open
  // + 4 of these). All done, so the open-queue counts stay as pinned.
  const APPROVED_DONE = [
    {
      name: 'Maren Kolb',
      hole: 'how_to',
      subject: 'Merge two workspaces',
      body: 'We had a trial and a paid workspace. How do we merge them?',
      at: '2026-12-08T06:40:00Z',
    },
    {
      name: 'Tobias Renner',
      hole: 'how_to',
      subject: 'Export our conversations',
      body: 'Can we export all conversations to CSV for our records?',
      at: '2026-12-08T07:05:00Z',
    },
    {
      name: 'Sana Qureshi',
      hole: 'billing',
      subject: 'Update the card on file',
      body: 'Our company card was replaced. Where do I update it?',
      at: '2026-12-08T07:25:00Z',
    },
    {
      name: 'Piet Vos',
      hole: 'billing',
      subject: 'VAT number on the receipt',
      body: 'Our receipt is missing our VAT number. Can you add it?',
      at: '2026-12-08T07:45:00Z',
    },
    {
      name: 'Judith Amsel',
      hole: 'feature_request',
      subject: 'Snooze until a date',
      body: 'Snoozing by hours is nice; can I snooze until a chosen date?',
      at: '2026-12-08T08:05:00Z',
    },
    {
      name: 'Omar Benali',
      hole: 'how_to',
      subject: 'Invite an accountant',
      body: 'Can I invite our accountant without giving her a full seat?',
      at: '2026-12-08T08:30:00Z',
    },
    {
      name: 'Lenny Truitt',
      hole: 'bug',
      subject: 'Search ignores attachments',
      body: 'Searching finds the message text but not anything in attachments.',
      at: '2026-12-08T09:00:00Z',
    },
    {
      name: 'Frida Holm',
      hole: 'feature_request',
      subject: 'Dark mode for the widget',
      body: 'The widget is very bright at night. Any plan for a dark widget?',
      at: '2026-12-08T09:20:00Z',
    },
  ] as const;
  for (const spec of APPROVED_DONE) {
    const arrival = at(spec.at);
    const approvedAt = new Date(arrival.getTime() + 2 * 60 * 1000);
    const customerId = ensureCustomer({ name: spec.name, firstAt: arrival }).id;
    const id = `cnv-approved-${spec.name.split(' ')[0]?.toLowerCase()}`;
    buildConversation({
      id,
      hole: spec.hole as PigeonholeKey,
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status: 'done',
      conf: 91,
      snoozedUntil: null,
      lastMessageAt: approvedAt,
    });
    addIncoming(id, spec.body, arrival);
    draftRows.push({
      id: `draft-${id}`,
      conversationId: id,
      body: `Hi ${spec.name.split(' ')[0]}, here is the answer, checked against your workspace. Reply here if anything is still open.`,
      status: 'sent',
      approvedById: 'usr-wren',
      sentAt: approvedAt,
      createdAt: new Date(arrival.getTime() + 60 * 1000),
    });
    decisionRows.push({
      id: `dec-${id}`,
      draftId: `draft-${id}`,
      autonomy: 'ask_first',
      confidence: 91,
      actedOn: 'approved',
      createdAt: approvedAt,
    });
    messageRows.push({
      id: `msg-${id}-out`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: `Hi ${spec.name.split(' ')[0]}, here is the answer, checked against your workspace. Reply here if anything is still open.`,
      sentByType: 'ami',
      approvedByUserId: 'usr-wren',
      createdAt: approvedAt,
    });
    activityRows.push(
      {
        id: `act-${id}-drafted`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'drafted',
        actorType: 'ami',
        createdAt: new Date(arrival.getTime() + 60 * 1000),
      },
      {
        id: `act-${id}-approved`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'approved',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: approvedAt,
      },
      {
        id: `act-${id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'sent',
        actorType: 'ami',
        createdAt: approvedAt,
      },
    );
  }
}

/** The four handoffs Ami passed over earlier and the team completed (W-41). */
export function seedHandedDone(ctx: SeedContext): void {
  const { handoffRows, messageRows, activityRows, ensureCustomer, buildConversation, addIncoming } =
    ctx;
  // Four handoffs Ami passed over earlier in the day and the team
  // completed (W-41: 6 handed = these 4 + the 2 still open). Each holds
  // the customer exactly once (W-40), like the open ones do.
  const HANDED_DONE = [
    {
      name: 'Bruno Kastner',
      subject: 'Contract clause question',
      body: 'Section 4 of our contract conflicts with your terms. Who decides?',
      at: '2026-12-08T06:10:00Z',
    },
    {
      name: 'Alma Reyes',
      subject: 'Security questionnaire',
      body: 'Our SOC 2 review needs your security questionnaire filled in.',
      at: '2026-12-08T06:35:00Z',
    },
    {
      name: 'Dmitri Volkov',
      subject: 'Legal hold on our account',
      body: 'Please place a legal hold on our account until the dispute ends.',
      at: '2026-12-08T07:15:00Z',
    },
    {
      name: 'Greta Lindqvist',
      subject: 'Data processing addendum',
      body: 'We need a DPA signed before we can send customer data.',
      at: '2026-12-08T07:55:00Z',
    },
  ] as const;
  for (const spec of HANDED_DONE) {
    const arrival = at(spec.at);
    const heldAt = new Date(arrival.getTime() + 2 * 60 * 1000);
    const customerId = ensureCustomer({ name: spec.name, firstAt: arrival }).id;
    const id = `cnv-handed-${spec.name.split(' ')[0]?.toLowerCase()}`;
    buildConversation({
      id,
      hole: 'needs_a_human',
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status: 'done',
      conf: 41,
      snoozedUntil: null,
      lastMessageAt: heldAt,
      handoffReason: 'legal_and_security',
    });
    addIncoming(id, spec.body, arrival);
    handoffRows.push({
      id: `hand-${id}`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      theRule: 'House rule: anything legal or about contracts goes to a human.',
      theFacts: spec.body,
      worthKnowing: null,
      holdingReplySentAt: heldAt,
      holdingReplyBody: `Hi ${spec.name.split(' ')[0]}, this one goes to a person on our team, and you will hear from them here today.`,
      suggestedUserId: 'usr-wren',
      createdAt: arrival,
    });
    messageRows.push({
      id: `msg-${id}-holding`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: `Hi ${spec.name.split(' ')[0]}, this one goes to a person on our team, and you will hear from them here today.`,
      sentByType: 'ami',
      isHoldingReply: true,
      createdAt: heldAt,
    });
    activityRows.push(
      {
        id: `act-${id}-handed-off`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'handed_off',
        actorType: 'ami',
        createdAt: arrival,
      },
      {
        id: `act-${id}-done`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'done',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: heldAt,
      },
    );
  }
}

/** Section 5: customer history beyond today (the "Earlier" list, W-16). */
export function seedHistory(ctx: SeedContext): void {
  const { draftRows, messageRows, activityRows, ensureCustomer, buildConversation, addIncoming } =
    ctx;
  // 5. Customer history beyond today (the "Earlier" list, W-16).
  const HISTORY = [
    {
      id: 'cnv-nell-invite-teammate',
      name: 'Nell Abara',
      hole: 'how_to',
      subject: 'How do I invite a teammate?',
      body: 'How do I invite a teammate to our workspace?',
      at: '2026-10-12T11:00:00Z',
      reply:
        'in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.',
    },
    {
      id: 'cnv-nell-invoice-address',
      name: 'Nell Abara',
      hole: 'billing',
      subject: 'Invoice address for our bookkeeper',
      body: 'Can our bookkeeper get a copy of every invoice?',
      at: '2026-10-03T10:00:00Z',
      reply:
        'yes. Open Settings, then Billing, and add a billing email. They get a copy of every invoice automatically.',
    },
    {
      id: 'cnv-viktor-three-seats',
      name: 'Viktor Elmgren',
      hole: 'billing',
      subject: 'Add three more seats',
      body: 'Three new hires start next week. Can you add three seats to our plan?',
      at: '2026-10-02T09:00:00Z',
      reply:
        'done. Three seats are on your plan, and your next invoice includes them at $29.00 each.',
    },
    {
      id: 'cnv-viktor-kind-words',
      name: 'Viktor Elmgren',
      hole: 'kind_words',
      subject: 'You saved my launch',
      body: 'Your team turned our export problem around in a day. Thank you!',
      at: '2026-08-19T15:00:00Z',
      reply: 'thank you, Viktor. I have shared this with the team.',
    },
    {
      id: 'cnv-viktor-onboarding',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Onboarding for a new team',
      body: 'What is the fastest way to get twelve people set up?',
      at: '2026-06-10T09:30:00Z',
      reply:
        'invite everyone from Settings, then People. They each get an email and join with one click.',
    },
    {
      id: 'cnv-viktor-sso-question',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Do you support single sign-on?',
      body: 'Our IT team asks whether single sign-on is available.',
      at: '2026-05-04T14:00:00Z',
      reply:
        'single sign-on is part of the Airforce plan. I can arrange a call with our team about it.',
    },
    {
      id: 'cnv-viktor-export-help',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Export our time entries',
      body: 'How do we export a year of time entries?',
      at: '2026-04-21T11:45:00Z',
      reply:
        'open Reports, choose the date range, and press Export. One file arrives with every entry in it.',
    },
    {
      id: 'cnv-viktor-first-ticket',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Getting started with Bird Seed',
      body: 'We just signed up. What should we set up first?',
      at: '2026-02-02T10:15:00Z',
      reply:
        'welcome. Connect your support address on the Connectors screen first, then invite the team.',
    },
    {
      id: 'cnv-viktor-invoice-copy',
      name: 'Viktor Elmgren',
      hole: 'billing',
      subject: 'Copy of our March invoice',
      body: 'Can you send a copy of the March invoice?',
      at: '2026-03-20T13:20:00Z',
      reply: 'here it is. I have resent the March invoice to your billing address.',
    },
  ] as const;
  for (const h of HISTORY) {
    const arrival = at(h.at);
    const drawn = CONVERSATIONS.find((c) => c.name === h.name);
    const customerId = ensureCustomer({
      name: h.name,
      company: drawn?.company,
      email: drawn?.email,
      plan: drawn?.plan,
      seats: drawn?.seats,
      since: drawn?.since,
      renews: drawn?.renews,
      firstAt: arrival,
    }).id;
    const answeredAt = new Date(arrival.getTime() + 30 * 60 * 1000);
    buildConversation({
      id: h.id,
      hole: h.hole,
      customerId,
      subject: h.subject,
      body: h.body,
      at: arrival,
      status: 'done',
      conf: 91,
      snoozedUntil: null,
      lastMessageAt: answeredAt,
    });
    addIncoming(h.id, h.body, arrival);
    const reply = `Hi ${firstName(h.name)}, ${h.reply}`;
    draftRows.push({
      id: `draft-${h.id}`,
      conversationId: h.id,
      body: reply,
      status: 'sent',
      sentAt: answeredAt,
      createdAt: answeredAt,
    });
    messageRows.push({
      id: `msg-${h.id}-out`,
      conversationId: h.id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: reply,
      sentByType: 'ami',
      createdAt: answeredAt,
    });
    activityRows.push({
      id: `act-${h.id}-sent`,
      organizationId: ORGANIZATION_ID,
      conversationId: h.id,
      action: 'sent',
      actorType: 'ami',
      createdAt: answeredAt,
    });
  }
}

/** The inbox tables' write-out: customers first, then their rows. */
export async function writeOutInboxRows(db: AnyDb, ctx: SeedContext): Promise<void> {
  const {
    customers,
    conversationRows,
    messageRows,
    draftRows,
    factRows,
    decisionRows,
    handoffRows,
  } = ctx;
  await db.insert(customer).values([...customers.values()]);
  await db.insert(conversation).values(conversationRows);
  await db.insert(message).values(messageRows);
  await db.insert(amiDraft).values(draftRows);
  await db.insert(amiFact).values(factRows);
  await db.insert(amiDecision).values(decisionRows);
  await db.insert(handoff).values(handoffRows);
}
