/**
 * The display mappers' prototype-exact words: the snoozed row's chip
 * (#inbox-snoozed) and Ami's holding reply label (#inbox-done-reopen).
 */
import { describe, expect, it } from 'vitest';

import type { ConversationDetail } from '@/core/conversations/detail';
import type { ConversationRow } from '@/core/conversations/rows';

import {
  assigneeChipOf,
  chatRowLines,
  customerFactRows,
  customerSpokeLast,
  loopInLogTime,
  toDraftCardView,
  toEvidenceView,
  toLowConfidenceView,
  toHandoffNoteView,
  toQueueRowView,
  toThreadMessageViews,
} from './view';

describe('toHandoffNoteView eyebrow (retest defect 3)', () => {
  it('names the chat visitor, not the hole owner, in the eyebrow', () => {
    const detail = {
      customer: { name: 'Chat visitor 22ea2d45', email: null },
      handoff: {
        reason: 'ami_stepped_back',
        theRule: 'Ami promised a person would follow up; a person owes the reply.',
        theFacts: 'How do I import my seed catalog?',
        worthKnowing: null,
        suggestedTeammate: null,
        loopIns: [],
      },
    } as unknown as ConversationDetail;
    const view = toHandoffNoteView(detail);
    expect(view?.eyebrow).toBe('Handoff note for Chat visitor 22ea2d45');
  });

  it("uses the visitor's real name once one is known", () => {
    const detail = {
      customer: { name: 'Nell Abara', email: 'nell@example.com' },
      handoff: {
        reason: 'contract_question',
        theRule: 'Never draft or answer questions about prices, contracts, or legal matters.',
        theFacts: 'What does renewal cost?',
        worthKnowing: null,
        suggestedTeammate: null,
        loopIns: [],
      },
    } as unknown as ConversationDetail;
    const view = toHandoffNoteView(detail);
    expect(view?.eyebrow).toBe('Handoff note for Nell');
  });
});

const NOW = new Date('2026-12-08T12:00:00Z');

const baseRow: ConversationRow = {
  id: 'cnv-1',
  pigeonholeId: 'hole-1',
  customerName: 'Malin Ostrander',
  at: new Date('2026-12-07T09:00:00Z'),
  subject: 'Pausing our plan for the summer',
  messageStart: 'We close the studio in July. Can we pause our plan for the month?',
  reasonChip: null,
  chip: 'Needs you',
  snoozedUntil: null,
  fromChat: false,
};

describe('toQueueRowView with a snoozed row (#inbox-snoozed)', () => {
  it('keeps the message snippet and turns the chip into the snooze words', () => {
    const row = toQueueRowView(
      {
        ...baseRow,
        snoozedUntil: new Date('2026-12-09T09:00:00Z'),
        chip: 'Needs you',
      },
      { name: 'Billing', nameKey: 'billing' },
      NOW,
    );
    expect(row.chipLabel).toBe('Snoozed until tomorrow, 9:00 AM');
    expect(row.chipTone).toBe('neutral');
    expect(row.snippet).toBe('We close the studio in July. Can we pause our plan for the month?');
  });

  it('leaves an unsnoozed row alone', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW);
    expect(row.chipLabel).toBe('Needs you');
    expect(row.chipTone).toBe('solid');
  });
});

describe('toQueueRowView with a holding-line row (AL-7, one orange chip)', () => {
  it('renders the stepped-back chip orange, with no reason chip repeating it', () => {
    // The row core hands over already carries one chip: the status chip
    // owns the words and the reason chip was suppressed at the source.
    // The view's only job is the tone — a handoff never wears a send's
    // green, and the queue renders one Chip, not two.
    const row = toQueueRowView(
      {
        ...baseRow,
        chip: 'Ami stepped back',
        reasonChip: null,
      },
      { name: 'Needs a human', nameKey: 'needs-a-human' },
      NOW,
    );
    expect(row.chipLabel).toBe('Ami stepped back');
    expect(row.chipTone).toBe('orange');
    expect(row.reasonChip).toBeNull();
  });

  it('keeps the solid reason chip when it adds words the status chip lacks', () => {
    const row = toQueueRowView(
      {
        ...baseRow,
        chip: 'Ami stepped back',
        reasonChip: 'Contract question',
      },
      { name: 'Needs a human', nameKey: 'needs-a-human' },
      NOW,
    );
    expect(row.chipLabel).toBe('Ami stepped back');
    expect(row.chipTone).toBe('orange');
    expect(row.reasonChip).toBe('Contract question');
    expect(row.reasonChipTone).toBe('solid');
  });

  it('wears the holding orange on the fresh-row shape, where a draft beats the reply', () => {
    // The checker's Dec 10 drift (visitor 4a3a0250, head adac512): a fresh
    // chat row's status chip reads "Ami drafted" (draft beats reply), so
    // the step-back words survive on the reason chip — which the queue
    // rendered hardcoded solid, the Needs-you black. The words carry the
    // holding tone wherever they render: the handoff never wears that
    // solid, whichever chip speaks it.
    const row = toQueueRowView(
      {
        ...baseRow,
        chip: 'Ami drafted',
        reasonChip: 'Ami stepped back',
      },
      { name: 'Needs a human', nameKey: 'needs-a-human' },
      NOW,
    );
    expect(row.chipLabel).toBe('Ami drafted');
    expect(row.chipTone).toBe('violet');
    expect(row.reasonChip).toBe('Ami stepped back');
    expect(row.reasonChipTone).toBe('orange');
  });
});

// D-1 (Dec 9 sweep): a row's address keeps the list you came from — the
// list's own hole segment and the current filter — so opening a conversation
// beside the list never swaps it for the row's pigeonhole queue.
describe('toQueueRowView with the list address (D-1)', () => {
  it('builds the address from the list the row sits in, not the row hole', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW, {
      listKey: 'all',
      filter: 'needs-you',
    });
    expect(row.href).toBe('/inbox/all/cnv-1?filter=needs-you');
  });

  it('keeps the pigeonhole list when the row sits in one, same filter', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW, {
      listKey: 'billing',
      filter: 'snoozed',
    });
    expect(row.href).toBe('/inbox/billing/cnv-1?filter=snoozed');
  });

  it('carries no filter query on the All filter', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW, {
      listKey: 'all',
      filter: 'all',
    });
    expect(row.href).toBe('/inbox/all/cnv-1');
  });

  it('falls back to the row hole address without a list address', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW);
    expect(row.href).toBe('/inbox/billing/cnv-1');
  });
});

describe('toThreadMessageViews holding reply (#inbox-done-reopen)', () => {
  const detail = {
    customer: { name: 'Agnes Bellweather' },
    messages: [
      {
        id: 'msg-1',
        direction: 'outgoing',
        channel: 'gmail',
        body: 'Hi Agnes, I have passed this to Wren.',
        sentBy: 'Ami',
        createdAt: new Date('2026-12-08T09:06:00Z'),
        holdingReply: true,
      },
      {
        id: 'msg-2',
        direction: 'outgoing',
        channel: 'gmail',
        body: 'A later Ami message.',
        sentBy: 'Ami',
        createdAt: new Date('2026-12-08T10:00:00Z'),
        holdingReply: false,
      },
    ],
  } as unknown as ConversationDetail;

  it('labels the holding reply and leaves other Ami messages alone', () => {
    const views = toThreadMessageViews(detail);
    expect(views[0]?.context).toBe('sent a holding reply');
    expect(views[0]?.time).toBe('9:06 AM');
    expect(views[1]?.context).toBeUndefined();
  });

  it('words the byline in the workspace zone: 11:19 PM Eastern, not 4:19 AM UTC (TZ-1)', () => {
    const evening = {
      customer: { name: 'Agnes Bellweather' },
      messages: [
        {
          id: 'msg-1',
          direction: 'incoming',
          channel: 'chat',
          body: 'How do I snooze a conversation?',
          createdAt: new Date('2026-12-10T04:19:00Z'),
        },
      ],
    } as unknown as ConversationDetail;
    const views = toThreadMessageViews(evening, 'America/New_York');
    expect(views[0]?.time).toBe('11:19 PM via chat');
  });
});

/** A detail the answer-state mappers can read, with one field overridden per case. */
function answerDetail(overrides: Partial<ConversationDetail>): ConversationDetail {
  return {
    id: 'cnv-9',
    subject: 'I was charged twice this month',
    status: 'open',
    pigeonhole: {
      id: 'hole-billing',
      name: 'Billing',
      color: 'blue',
      autonomy: 'ask_first',
      confidenceThreshold: 60,
    },
    sortAlternativeName: null,
    sortConfidence: 98,
    assignedTo: null,
    snoozedUntil: null,
    holdingReplySentAt: null,
    messages: [],
    draft: null,
    facts: [],
    customer: {
      id: 'cus-1',
      name: 'Nell Abara',
      email: 'nell@example.com',
      company: null,
      plan: null,
      joinedAt: null,
      refunds: null,
    },
    ...overrides,
  } as unknown as ConversationDetail;
}

describe('toDraftCardView across the answer states', () => {
  it('maps a waiting draft to the ready card with its refund offer (#inbox-draft)', () => {
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-1',
          body: 'Sorry about the double charge.',
          status: 'draft',
          senderType: 'ami',
          refundAmountCents: 5800,
          refundChargeId: 'ch_1',
          refundApproved: false,
          undoDeadline: null,
          failureMessage: null,
          approvedBy: null,
        },
        facts: [{ source: 'stripe', text: 'Two $29 charges on November 3rd.' }],
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('ready');
    expect(view).toMatchObject({
      draftId: 'dft-1',
      setting: 'Billing is set to Ask first',
      body: 'Sorry about the double charge.',
      refundOffer: 'Also refund $58.00 in Stripe when this sends',
      approveChecked: false,
      draftOnly: false,
    });
  });

  it('marks an Ami draft in a Draft only hole so the card drops the approve act (AL-1)', () => {
    const view = toDraftCardView(
      answerDetail({
        pigeonhole: {
          id: 'hole-billing',
          name: 'Billing',
          color: 'blue',
          autonomy: 'draft_only',
          confidenceThreshold: 60,
        },
        draft: {
          id: 'dft-1',
          body: 'Sorry about the double charge.',
          status: 'draft',
          senderType: 'ami',
          refundAmountCents: null,
          refundChargeId: null,
          refundApproved: false,
          undoDeadline: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('ready');
    expect(view).toMatchObject({ draftOnly: true });
  });

  it('does not mark a person-authored draft in a Draft only hole as draft-only (AL-1)', () => {
    // The person's own reply may send from a Draft only hole — the lock is
    // on Ami-authored sends, not on the person's.
    const view = toDraftCardView(
      answerDetail({
        pigeonhole: {
          id: 'hole-billing',
          name: 'Billing',
          color: 'blue',
          autonomy: 'draft_only',
          confidenceThreshold: 60,
        },
        draft: {
          id: 'dft-1',
          body: 'Sorry about the double charge.',
          status: 'draft',
          senderType: 'user',
          refundAmountCents: null,
          refundChargeId: null,
          refundApproved: false,
          undoDeadline: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('ready');
    expect(view).toMatchObject({ draftOnly: false });
  });

  it('maps a pending send to the sent/undo banner with the seconds left (W-24)', () => {
    const undoDeadline = new Date(Date.now() + 8 * 1000);
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-2',
          body: 'The refund is on its way.',
          status: 'pending_send',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: true,
          undoDeadline,
          refundChargeId: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view).toMatchObject({
      kind: 'sending',
      draftId: 'dft-2',
      undoSeconds: 8,
      undoDeadline: undoDeadline.toISOString(),
      title: 'Sent',
    });
  });

  it('keeps the refund words on a pending send that actually refunds (W-39)', () => {
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-2b',
          body: 'Sorry about the double charge — the refund is on its way.',
          status: 'pending_send',
          senderType: 'ami',
          refundAmountCents: 5800,
          refundApproved: true,
          undoDeadline: null,
          refundChargeId: 'ch_1',
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view).toMatchObject({ kind: 'sending', title: 'Sent, and the refund is on its way' });
  });

  it('drops the refund words when the send was approved without the refund box (W-39)', () => {
    // The dispatch refunds only when refundApproved is true (send.ts), so
    // the toast must not promise one for an approved-without-refund send.
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-2c',
          body: 'Sorry about the double charge.',
          status: 'pending_send',
          senderType: 'ami',
          refundAmountCents: 5800,
          refundApproved: false,
          undoDeadline: null,
          refundChargeId: 'ch_1',
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view).toMatchObject({ kind: 'sending', title: 'Sent' });
  });

  it('maps a sent draft to the refund-done notice (#inbox-sent)', () => {
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-3',
          body: 'Sent.',
          status: 'sent',
          senderType: 'ami',
          refundAmountCents: 5800,
          refundApproved: true,
          undoDeadline: null,
          refundChargeId: 'ch_1',
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('sent');
    expect(view).toMatchObject({
      refundNotice: {
        title: 'Refunded $58.00 in Stripe',
        words: "It should reach Nell's card in 3 to 5 business days.",
      },
    });
  });

  it('maps a failed send to the failed card (#inbox-not-sent)', () => {
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-4',
          body: 'The reply Gmail refused.',
          status: 'failed',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: false,
          undoDeadline: null,
          failureMessage: 'Gmail did not accept it',
          refundChargeId: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('failed');
    expect(view).toMatchObject({ draftId: 'dft-4' });
  });

  it('maps a set-aside draft to the taken-over card with the composer (#inbox-take-over)', () => {
    const view = toDraftCardView(
      answerDetail({
        draft: {
          id: 'dft-5',
          body: 'Set aside.',
          status: 'set_aside',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: false,
          undoDeadline: null,
          refundChargeId: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('taken');
    expect(view).toMatchObject({
      line: 'You took this one. Ami\u2019s draft is set aside.',
      composer: {
        label: 'Your reply to Nell',
        note: 'Sends from Wren, not from Ami.',
        // W-27 and the answer prototype (inbox-take-over): the composer
        // opens EMPTY — the criterion reads "an empty composer opens", and
        // a prefill reads as the person's own words under their name.
        body: '',
      },
    });
  });

  it('marks a failed Ami draft in a Draft only hole so the card offers Send, not Try again (AL-1)', () => {
    // Try again re-enters the send path as Ami — a Draft only hole refuses
    // that at the server (retryFailedDraft), so the card must not offer it.
    const view = toDraftCardView(
      answerDetail({
        pigeonhole: {
          id: 'hole-urgent',
          name: 'Urgent',
          color: 'red',
          autonomy: 'draft_only',
          confidenceThreshold: 60,
        },
        draft: {
          id: 'dft-6',
          body: 'The reply Gmail refused.',
          status: 'failed',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: false,
          undoDeadline: null,
          failureMessage: 'Gmail did not accept it',
          refundChargeId: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view?.kind).toBe('failed');
    expect(view).toMatchObject({ draftId: 'dft-6', draftOnly: true });
  });

  it('shows the paused card with the setting and no actions (W-28)', () => {
    const view = toDraftCardView(
      answerDetail({
        pigeonhole: {
          id: 'hole-legal',
          name: 'Legal',
          color: 'gray',
          autonomy: 'never',
          confidenceThreshold: 60,
        },
        draft: {
          id: 'dft-6',
          body: 'A draft a paused hole keeps quiet about.',
          status: 'draft',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: false,
          undoDeadline: null,
          refundChargeId: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view).toEqual({
      kind: 'paused',
      setting: 'Legal is set to Never Ami',
    });
  });

  it("#247: a reserved hole with a legacy stored level reads the reserved words, not 'Draft only'", () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the draft header read "Needs a
    // human is set to Draft only". The detail resolves the hole by its
    // slug (effectiveAutonomy), so the header carries the reserved words
    // and the card is the paused one — whatever the stored level said.
    const view = toDraftCardView(
      answerDetail({
        pigeonhole: {
          id: 'hole-legacy-reserved',
          name: 'Needs a human',
          color: 'violet',
          // What effectiveAutonomy('needs-a-human', 'draft_only') resolves.
          autonomy: 'never',
          confidenceThreshold: 60,
        },
        draft: {
          id: 'dft-7',
          body: 'A draft the reserved hole must not have.',
          status: 'draft',
          senderType: 'ami',
          refundAmountCents: null,
          refundApproved: false,
          undoDeadline: null,
          refundChargeId: null,
          failureMessage: null,
          approvedBy: null,
        },
      }) as unknown as ConversationDetail,
      'Wren Castellanos',
    );
    expect(view).toEqual({
      kind: 'paused',
      setting: 'Needs a human is set to Never Ami',
    });
  });
});

describe('toEvidenceView (W-22)', () => {
  it('labels the sources and stays empty without facts', () => {
    expect(toEvidenceView([])).toBeNull();
    expect(
      toEvidenceView([
        { source: 'stripe', text: 'Two $29 charges.' },
        { source: 'notion', text: 'The refund policy.' },
      ]),
    ).toEqual({
      title: 'What Ami checked',
      rows: [
        { source: 'Stripe', text: 'Two $29 charges.' },
        { source: 'Notion', text: 'The refund policy.' },
      ],
    });
  });

  it('carries a fact source URL through, and a fact without one stays plain', () => {
    expect(
      toEvidenceView([
        {
          source: 'notion',
          text: 'page "Help: refund policy"',
          sourceUrl: 'https://www.notion.so/birdseed/Help-refund-policy',
        },
        { source: 'pigeon-docs', text: 'Connect a tool: Connectors in the sidebar.' },
      ]),
    ).toEqual({
      title: 'What Ami checked',
      rows: [
        {
          source: 'Notion',
          text: 'page "Help: refund policy"',
          sourceUrl: 'https://www.notion.so/birdseed/Help-refund-policy',
        },
        {
          source: 'Pigeon docs',
          text: 'Connect a tool: Connectors in the sidebar.',
        },
      ],
    });
  });
});

describe('toLowConfidenceView (W-25)', () => {
  it('speaks only under the hole confidence floor', () => {
    const under = toLowConfidenceView(
      answerDetail({
        sortConfidence: 52,
        sortAlternativeName: 'How-to',
      }),
    );
    expect(under?.words).toBe(
      "It could be How-to or Billing, so Ami didn't draft a reply. Move it if Billing is wrong.",
    );
    expect(toLowConfidenceView(answerDetail({ sortConfidence: 98 }))).toBeNull();
    expect(toLowConfidenceView(answerDetail({ sortConfidence: null }))).toBeNull();
  });
});

describe('assigneeChipOf (W-16)', () => {
  it('names the assignee by first name, as the prototype draws it', () => {
    expect(assigneeChipOf('Wren Castellanos')).toBe('Assigned to Wren');
  });

  it('is null when no one is assigned', () => {
    expect(assigneeChipOf(null)).toBe(null);
  });
});

describe('loopInLogTime (W-38, OD4-05)', () => {
  it('reads the clock in UTC, so the log line never shifts with the server zone', () => {
    // 02:00Z is 21:00 the previous day in New York: the local-time read
    // drew "9:00 PM", the UTC rule draws "2:00 AM".
    expect(loopInLogTime(new Date('2026-12-08T02:00:00Z'))).toBe('2:00 AM');
    expect(loopInLogTime(new Date('2026-12-08T14:05:00Z'))).toBe('2:05 PM');
  });
});

describe('customerFactRows (D-17, the Dec 9 sweep)', () => {
  // A chat visitor with nothing known beyond the conversation count —
  // previously the panel filled with "Not checked yet"/"None yet" rows.
  const unknownVisitor = {
    id: 'cus-1',
    name: 'Imani Brooks',
    email: null,
    company: null,
    plan: null,
    seats: null,
    lastRating: null,
    connectedAccounts: [],
    customerSince: null,
    conversationCount: 3,
  };

  it('shows only the conversation count when plan, since and rating are unknown', () => {
    expect(customerFactRows(unknownVisitor)).toEqual([{ label: 'Conversations', value: '3' }]);
  });

  it('keeps a Stripe-known plan on the panel', () => {
    expect(customerFactRows({ ...unknownVisitor, plan: 'Studio', seats: 2 })).toEqual([
      { label: 'Plan', value: 'Studio, 2 seats' },
      { label: 'Conversations', value: '3' },
    ]);
  });

  it('keeps a known customer-since and rating on the panel', () => {
    const rows = customerFactRows({
      ...unknownVisitor,
      customerSince: new Date('2026-10-01T00:00:00Z'),
      lastRating: 'Great',
    });
    expect(rows.map((row) => row.label)).toEqual([
      'Conversations',
      'Customer since',
      'Last rating',
    ]);
  });
});

describe('chatRowLines (D-11, the Dec 9 sweep)', () => {
  it('shows a chat row\u2019s first message once \u2014 as the subject, snippet empty', () => {
    expect(
      chatRowLines({
        subject: 'How do I pause Ami for a day? [Pigeon test, Draft only le\u2026',
        messageStart: 'How do I pause Ami for a day? [Pigeon test, Draft only le\u2026',
        fromChat: true,
      }),
    ).toEqual({
      subject: 'How do I pause Ami for a day? [Pigeon test, Draft only le\u2026',
      snippet: '',
    });
  });

  it('keeps the subject-over-snippet shape on an email row', () => {
    expect(
      chatRowLines({
        subject: 'Pausing our plan for the summer',
        messageStart: 'We close the studio in July.',
        fromChat: false,
      }),
    ).toEqual({
      subject: 'Pausing our plan for the summer',
      snippet: 'We close the studio in July.',
    });
  });

  it('treats a pre-D-15 chat row as a chat by its duplicated words, not the flag alone', () => {
    // Rows stored before D-15's longer subject carry a subject cut at the
    // old 60 chars; the equality check catches a chat whose stored subject
    // still equals the message start, whatever the flag says.
    expect(
      chatRowLines({
        subject: 'Same words',
        messageStart: 'Same words',
        fromChat: false,
      }),
    ).toEqual({ subject: 'Same words', snippet: '' });
  });
});

describe('customerSpokeLast (todo_bWWWRJr7, the Dec 10 retest)', () => {
  // The retest's thread shape: the visitor asked, Imani replied as a
  // person, the visitor wrote a follow-up — and the footer still read
  // "Sent by Imani …" with no way to answer. The state must follow who
  // spoke LAST, never "was a reply ever sent".
  const personReply = {
    id: 'msg-2',
    direction: 'outgoing',
    channel: 'chat',
    body: 'Hi, Imani here — the refund is on its way.',
    sentBy: 'Imani Brooks',
    createdAt: new Date('2026-12-10T05:50:00Z'),
    approvedBy: null,
    holdingReply: false,
  };
  const customerFollowUp = {
    id: 'msg-3',
    direction: 'incoming',
    channel: 'chat',
    body: 'Thanks — any update?',
    sentBy: null,
    createdAt: new Date('2026-12-10T05:52:00Z'),
    approvedBy: null,
    holdingReply: false,
  };

  it('is true when the newest message is the customer follow-up after a person reply', () => {
    const detail = answerDetail({
      messages: [
        {
          id: 'msg-1',
          direction: 'incoming',
          channel: 'chat',
          body: 'I was charged twice.',
          sentBy: null,
          createdAt: new Date('2026-12-10T05:48:00Z'),
          approvedBy: null,
          holdingReply: false,
        },
        personReply,
        customerFollowUp,
      ],
    }) as unknown as ConversationDetail;
    expect(customerSpokeLast(detail)).toBe(true);
  });

  it('is false while the person reply is the last word (W-39 keeps the bar up anyway)', () => {
    const detail = answerDetail({
      messages: [
        {
          id: 'msg-1',
          direction: 'incoming',
          channel: 'chat',
          body: 'I was charged twice.',
          sentBy: null,
          createdAt: new Date('2026-12-10T05:48:00Z'),
          approvedBy: null,
          holdingReply: false,
        },
        personReply,
      ],
    }) as unknown as ConversationDetail;
    expect(customerSpokeLast(detail)).toBe(false);
  });

  it('is false after the follow-up is answered — the state rolls forward', () => {
    const detail = answerDetail({
      messages: [
        {
          id: 'msg-1',
          direction: 'incoming',
          channel: 'chat',
          body: 'I was charged twice.',
          sentBy: null,
          createdAt: new Date('2026-12-10T05:48:00Z'),
          approvedBy: null,
          holdingReply: false,
        },
        personReply,
        customerFollowUp,
        {
          id: 'msg-4',
          direction: 'outgoing',
          channel: 'chat',
          body: 'Just refunded it — check your email.',
          sentBy: 'Imani Brooks',
          createdAt: new Date('2026-12-10T05:54:00Z'),
          approvedBy: null,
          holdingReply: false,
        },
      ],
    }) as unknown as ConversationDetail;
    expect(customerSpokeLast(detail)).toBe(false);
  });

  it('never counts the holding reply as an answer (W-3): a holding line then a customer message is still open', () => {
    const detail = answerDetail({
      messages: [
        {
          id: 'msg-1',
          direction: 'incoming',
          channel: 'chat',
          body: 'I was charged twice.',
          sentBy: null,
          createdAt: new Date('2026-12-10T05:48:00Z'),
          approvedBy: null,
          holdingReply: false,
        },
        {
          id: 'msg-2',
          direction: 'outgoing',
          channel: 'chat',
          body: 'Wren will follow up today.',
          sentBy: 'Ami',
          createdAt: new Date('2026-12-10T05:49:00Z'),
          approvedBy: null,
          holdingReply: true,
        },
        customerFollowUp,
      ],
    }) as unknown as ConversationDetail;
    expect(customerSpokeLast(detail)).toBe(true);
  });

  it('is false on an empty thread', () => {
    const detail = answerDetail({ messages: [] }) as unknown as ConversationDetail;
    expect(customerSpokeLast(detail)).toBe(false);
  });
});
