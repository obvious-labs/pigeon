/**
 * Server-side display mappers: core's dated shapes become the finished
 * strings the client screens render. Pages call these, so the server and
 * the client never disagree about a time.
 */
import type { ConversationDetail, CustomerSummary } from '@/core/conversations/detail';
import { AMI_COPY, factSourceLabel } from '@/core/ami/copy';
import { draftSettingLine, amiMayDraft, parseAutonomyLevel } from '@/core/ami/autonomy';
import {
  channelLabel,
  formatCustomerSince,
  formatMessageTime,
  formatMonthDay,
  formatRowTime,
  formatSnoozedUntil,
  replyAddresseeOf,
} from '@/core/conversations/format';
import type { CustomerEarlierConversation } from '@/core/inbox/data';
import type { ConversationRow } from '@/core/conversations/rows';
import { firstNameOf } from '@/core/shared/names';

import { chipToneFor } from './chip-tone';
import { HOLDING_REPLY_CONTEXT } from '@/core/conversations/copy';
import { markerForHole } from './holes';
import { latestOpenCustomerMessage } from '@/core/shared/thread';
import type { ChipTone } from '@design/components/Chip';
import type { MarkerKind } from '@design/components/Marker';

/** One queue row, fully display-ready (W-15). */
export interface QueueRowView {
  id: string;
  href: string;
  name: string;
  markerKind: MarkerKind;
  markerTitle: string;
  time: string;
  subject: string;
  snippet: string;
  chipLabel: string;
  chipTone: ChipTone;
  /** Why Ami stepped back, chip-worded (W-34); null on ordinary rows. */
  reasonChip: string | null;
  /**
   * The reason chip's tone: the step-back words wear the holding line's
   * orange (the fresh-row shape renders them beside an "Ami drafted"
   * status chip — a handoff never renders the solid Needs-you black),
   * every other reason keeps the W-34 solid chip.
   */
  reasonChipTone: ChipTone;
}

export function toQueueRowView(
  row: ConversationRow,
  hole: { name: string; nameKey: string },
  now: Date,
  // D-1 (Dec 9 sweep): a row's address keeps the list you came from — the
  // list's own hole segment ('all' or the pigeonhole's nameKey) and the
  // current filter — so opening a conversation never swaps the list or the
  // heading. Omitted, the row falls back to its own hole's address (the
  // pre-D-1 spelling, kept for any caller that renders rows standalone).
  address?: { listKey: string; filter?: string },
  timeZone = 'UTC',
): QueueRowView {
  const rowHref = address
    ? `/inbox/${address.listKey}/${row.id}` +
      (address.filter && address.filter !== 'all' ? `?filter=${address.filter}` : '')
    : `/inbox/${hole.nameKey}/${row.id}`;
  const time = formatRowTime(row.at, now, timeZone);
  // D-11 (Dec 9 sweep): a chat's stored subject IS its first message —
  // the row showed those words twice. A chat row shows the first message
  // once, as the subject line; email and Slack rows keep the snippet.
  const lines = chatRowLines({
    subject: row.subject,
    messageStart: row.messageStart,
    fromChat: row.fromChat,
  });
  const snoozedUntil =
    row.snoozedUntil !== null && row.snoozedUntil.getTime() > now.getTime()
      ? row.snoozedUntil
      : null;
  // The prototype's #inbox-snoozed row keeps the message snippet and turns
  // the chip into the snooze's words: "Snoozed until tomorrow, 9:00 AM" —
  // worded in the viewer's zone like the notice on the open thread.
  const chipLabel = snoozedUntil
    ? `Snoozed until ${formatSnoozedUntil(snoozedUntil, now, timeZone)}`
    : row.chip;
  // The handoff rows carry a second, solid chip saying why (W-34); it
  // renders next to the status chip on the row.
  return {
    id: row.id,
    href: rowHref,
    name: row.customerName,
    markerKind: markerForHole(hole.nameKey),
    markerTitle: hole.name,
    time,
    subject: lines.subject,
    snippet: lines.snippet,
    chipLabel,
    chipTone: snoozedUntil ? 'neutral' : chipToneFor(row.chip),
    reasonChip: row.reasonChip,
    // AL-7: the step-back words wear the holding line's orange whichever
    // chip carries them; the other handoff reasons keep the W-34 solid.
    reasonChipTone: row.reasonChip === 'Ami stepped back' ? 'orange' : 'solid',
  };
}

/** One thread message, display-ready (W-16). */
export interface ThreadMessageView {
  who: string;
  /** Muted words after the name, e.g. "sent a holding reply" (#inbox-done-reopen). */
  context?: string;
  time: string;
  body: string;
  from: 'person' | 'ami' | 'team';
}

export function toThreadMessageViews(
  detail: ConversationDetail,
  timeZone = 'UTC',
): ThreadMessageView[] {
  return detail.messages.map((message) => {
    // TZ-1: the byline's clock answers to the workspace's zone, like the
    // snooze words on the same screen — not the server's UTC.
    const time = formatMessageTime(message.createdAt, timeZone);
    const via = `via ${channelLabel(message.channel)}`;
    // The message table stores 'incoming'/'outgoing'.
    // The prototype words the byline "Nell Abara at Fieldnote Studio"
    // (answer.html inbox): the company rides as muted context.
    if (message.direction !== 'outgoing') {
      return {
        who: detail.customer.name,
        context: detail.customer.company ? `at ${detail.customer.company}` : undefined,
        time: `${time} ${via}`,
        body: message.body,
        from: 'person',
      };
    }
    if (message.sentBy === 'Ami') {
      return {
        who: 'Ami',
        context: message.holdingReply
          ? HOLDING_REPLY_CONTEXT
          : message.approvedBy
            ? AMI_COPY.approvedByContext(firstNameOf(message.approvedBy))
            : undefined,
        time,
        body: message.body,
        from: 'ami',
      };
    }
    return {
      // The prototype names the sender by first name in the thread.
      who: message.sentBy ? firstNameOf(message.sentBy) : 'Team',
      time: `${time} ${via}`,
      body: message.body,
      from: 'team',
    };
  });
}

/**
 * The answer-work card(s) the conversation screen shows under the thread —
 * the drawn states of the answer prototype (W-23..W-27, W-31): the draft
 * with its actions, the sent/undo banner, the failed-send notice, and the
 * taken-over composer. The evidence card and the low-confidence notice
 * stand beside these; the screen composes them from the same detail.
 */
export type DraftCardView =
  /** W-23: Ami's draft waits for approval. `draftOnly` (AL-1) marks a hole
   * at Draft only: the approve tap cannot send Ami's draft there, so the
   * card drops it and the person sends their own words instead. */
  | {
      kind: 'ready';
      heading: string;
      draftId: string;
      setting: string;
      body: string;
      refundOffer: string | null;
      approveChecked: boolean;
      draftOnly?: boolean;
    }
  /** W-28/W-33: the hole paused Ami — the header stays, the body becomes
   * the pause note, and the actions go. */
  | { kind: 'paused'; setting: string }
  /** W-24/W-25: approved, holding the undo window — the banner reads sent. */
  | {
      kind: 'sending';
      draftId: string;
      body: string;
      title: string;
      /** The server clock's seed for the first paint; the running countdown
       * derives from the deadline on the client (OD10-09). */
      undoSeconds: number | null;
      /** The persisted instant the undo window closes (ISO). */
      undoDeadline: string | null;
    }
  /** W-24: gone out. The refund notice stands alone when a refund was approved. */
  | { kind: 'sent'; sentBy: 'ami' | 'user'; refundNotice: { title: string; words: string } | null }
  /** W-31: Gmail refused the send; the draft stays with a Try again action.
   * `draftOnly` (AL-1) marks a Draft only hole: Try again would send as Ami,
   * which the server refuses there, so the card offers the person's Send. */
  | {
      kind: 'failed';
      heading: string;
      draftId: string;
      setting: string;
      body: string;
      refundOffer: string | null;
      approveChecked: boolean;
      notSentWords: string;
      draftOnly?: boolean;
    }
  /** W-27 (the Dec 10 dogfood walk, defect 2): the person took it — Ami's draft is set aside,
   * and the composer opens EMPTY. The criterion reads "an empty composer
   * opens", so nothing of Ami's text rides in the field: a prefill there
   * reads as the person's own words under their name. */
  | { kind: 'taken'; line: string; composer: { label: string; note: string; body: string } | null };
/** The evidence card's rows: what Ami checked, with the source's label (W-22). */
export interface EvidenceView {
  title: string;
  rows: { source: string; text: string; sourceUrl?: string }[];
}

export function toEvidenceView(
  facts: { source: string; text: string; sourceUrl?: string }[],
): EvidenceView | null {
  if (facts.length === 0) {
    return null;
  }
  return {
    title: AMI_COPY.evidenceTitle,
    rows: facts.map((fact) => ({
      source: factSourceLabel(fact.source),
      text: fact.text,
      ...(fact.sourceUrl ? { sourceUrl: fact.sourceUrl } : {}),
    })),
  };
}

/**
 * The draft card for the conversation's newest draft, whatever its state.
 * A person's composer reply in its undo window reads as the same sent/undo
 * banner (one pending-send mechanism, W-27).
 */
export function toDraftCardView(
  detail: ConversationDetail,
  personName: string,
): DraftCardView | null {
  const draft = detail.draft;
  if (!draft) {
    return null;
  }
  const refundOffer =
    draft.refundAmountCents === null
      ? null
      : AMI_COPY.refundCheckLine(draft.refundAmountCents / 100);
  const setting = draftSettingLine(detail.pigeonhole.name, detail.pigeonhole.autonomy);
  const paused = !amiMayDraft(detail.pigeonhole.autonomy);
  // A composer reply's card is headed by the person's name, Ami's by Ami
  // (W-39: a failed human reply must not read as Ami's draft).
  const heading =
    draft.senderType === 'user' ? `${firstNameOf(personName)}'s reply` : AMI_COPY.draftHeading;

  if (draft.status === 'draft' || draft.status === 'failed') {
    // W-28/W-33: a hole at Never Ami or No reply keeps the draft card's
    // header but swaps the body for the pause note and drops the actions —
    // Ami may not act there, and the person writes the reply instead.
    if (paused && draft.senderType === 'ami') {
      return { kind: 'paused', setting };
    }
    const common = {
      heading,
      draftId: draft.id,
      setting,
      body: draft.body,
      refundOffer,
      approveChecked: draft.refundApproved,
    };
    // W-39: a failed notice carries the connector's own reason. AL-1: a
    // Draft only hole refuses an Ami send on the retry too (the same gate
    // approveDraftForSend applies), so the card marks it and the person's
    // Send replaces Try again.
    const draftOnly =
      draft.senderType === 'ami' && parseAutonomyLevel(detail.pigeonhole.autonomy) === 'draft_only';
    return draft.status === 'failed'
      ? {
          kind: 'failed',
          ...common,
          notSentWords: AMI_COPY.notSentWords(draft.failureMessage),
          draftOnly,
        }
      : {
          kind: 'ready',
          ...common,
          // AL-1: a Draft only hole never sends Ami's words — the card
          // says so by dropping the approve act (AnswerArea reads this).
          draftOnly,
        };
  }
  if (draft.status === 'pending_send' || draft.status === 'sending') {
    const undoSeconds = draft.undoDeadline
      ? Math.max(0, Math.ceil((draft.undoDeadline.getTime() - Date.now()) / 1000))
      : null;
    // W-39: the banner reflects what is actually going out — the refund
    // words only when a refund rides this send. An approved-without-refund
    // draft (box unticked) dispatches no refund (send.ts), so it reads the
    // neutral line, never the refund words.
    return {
      kind: 'sending',
      draftId: draft.id,
      body: draft.body,
      title: refundOffer && draft.refundApproved ? AMI_COPY.sentBanner : AMI_COPY.sentReplyBanner,
      undoSeconds,
      undoDeadline: draft.undoDeadline ? draft.undoDeadline.toISOString() : null,
    };
  }
  if (draft.status === 'set_aside') {
    return {
      kind: 'taken',
      line: AMI_COPY.takenOverLine(
        draft.refundApproved && draft.refundAmountCents !== null
          ? draft.refundAmountCents / 100
          : null,
      ),
      composer: {
        // W-5: the addressee is truthful — a person's first name, the chat
        // visitor's whole name.
        label: AMI_COPY.composerLabel(replyAddresseeOf(detail.customer.name)),
        note: AMI_COPY.composerNote(firstNameOf(personName)),
        // W-27 (the Dec 10 dogfood walk, defect 2): the criterion draws an empty composer —
        // "an empty composer opens". Ami's text stays on the set-aside
        // draft; the field is the person's own blank reply.
        body: '',
      },
    };
  }
  // sent: the thread carries the message; the refund notice stands alone.
  // W-39: the view says whose send it was — a person's sent reply keeps the
  // reply bar up so they can write again.
  return {
    kind: 'sent',
    sentBy: draft.senderType,
    refundNotice:
      draft.refundApproved && draft.refundAmountCents !== null
        ? {
            title: AMI_COPY.refundDoneTitle(draft.refundAmountCents / 100),
            words: AMI_COPY.refundDoneWords(firstNameOf(detail.customer.name)),
          }
        : null,
  };
}

/**
 * The header's assignee chip (W-16): "Assigned to <first name>", the
 * prototype's exact words, or null when no one is assigned.
 */
export function assigneeChipOf(assigneeName: string | null): string | null {
  return assigneeName ? `Assigned to ${firstNameOf(assigneeName)}` : null;
}

/**
 * The low-confidence notice (W-25): Ami sorted below the hole's floor, so
 * it drafted nothing and a person should move the conversation if the hole
 * is wrong. Null when the sort is fine or a person sorted it.
 */
export function toLowConfidenceView(detail: ConversationDetail): { words: string } | null {
  const confidence = detail.sortConfidence;
  if (confidence === null || confidence >= detail.pigeonhole.confidenceThreshold) {
    return null;
  }
  return {
    words: AMI_COPY.lowConfidenceWords(detail.sortAlternativeName, detail.pigeonhole.name),
  };
}

/** The plan line the prototype words: "Studio, 2 seats" (answer.html). */
function planLine(plan: string, seats: number | null): string {
  const named = plan.charAt(0).toUpperCase() + plan.slice(1);
  return seats === null ? named : `${named}, ${seats} seats`;
}

/**
 * The customer panel's facts, worded as answer.html draws them: the plan
 * with its seats, customer since, the conversation count, and the last
 * rating. The company shows in the person block, not here.
 *
 * D-17 (Dec 9 sweep): a fact the inbox cannot know stays off the panel —
 * plan and customer since ride the Stripe connector and last rating the
 * review flow, so every chat visitor's panel filled with "Not checked
 * yet"/"None yet" placeholders. Only the conversation count is always
 * known; a Connect-Stripe line is the owner's alternative, not taken —
 * hiding is the honest default while no connector exists.
 */
export function customerFactRows(customer: CustomerSummary): { label: string; value: string }[] {
  const rows = [{ label: 'Conversations', value: String(customer.conversationCount) }];
  if (customer.plan) {
    rows.unshift({ label: 'Plan', value: planLine(customer.plan, customer.seats) });
  }
  if (customer.customerSince) {
    rows.push({
      label: 'Customer since',
      value: formatCustomerSince(customer.customerSince),
    });
  }
  if (customer.lastRating) {
    rows.push({ label: 'Last rating', value: customer.lastRating });
  }
  return rows;
}

/** The panel's Connected section; null when the customer shows no accounts. */
export function toConnectedView(
  customer: CustomerSummary,
): { rows: { label: string; value: string }[] } | null {
  return customer.connectedAccounts.length === 0 ? null : { rows: customer.connectedAccounts };
}

/** One Earlier row: the conversation link plus its flock or answering line. */
export interface EarlierRowView {
  conversationHref: string;
  subject: string;
  /** The flock line, linked to the flock: "In a flock of 9, Sep 30". */
  flock: { href: string; words: string } | null;
  /** The answering line, plain words: "Answered by Ami, Oct 12". */
  answeredBy: string | null;
}

/** The panel's Earlier rows from the customer's other conversations. */
export function toEarlierView(earlier: CustomerEarlierConversation[]): EarlierRowView[] {
  return earlier.map((row) => ({
    conversationHref: `/inbox/all/${row.id}`,
    subject: row.subject,
    flock: row.flock
      ? {
          href: `/flocks/${row.flock.id}`,
          words: `In a flock of ${row.flock.memberCount}, ${formatMonthDay(row.flock.startedAt)}`,
        }
      : null,
    answeredBy: row.answeredBy
      ? `Answered by ${
          row.answeredBy === 'ami' ? 'Ami' : firstNameOf(row.answeredByName ?? 'a teammate')
        }, ${formatMonthDay(row.answeredAt ?? row.lastMessageAt)}`
      : null,
  }));
}

/** The handoff note (W-36), display-ready; null when Ami never stepped back. */
export interface HandoffNoteView {
  eyebrow: string;
  title: string;
  rule: string;
  facts: string;
  worth: string | null;
}

export function toHandoffNoteView(detail: ConversationDetail): HandoffNoteView | null {
  const handoff = detail.handoff;
  if (!handoff) {
    return null;
  }
  return {
    // Retest defect 3: "Handoff note for Wren" names the person the note
    // is ABOUT, not who it is FOR. The note is for the conversation's
    // visitor — "Handoff note for Chat visitor 22ea2d45", or the visitor's
    // name once a real one is known — so whoever picks up the thread
    // reads who they are answering.
    eyebrow: AMI_COPY.handoffNoteFor(replyAddresseeOf(detail.customer.name)),
    title: AMI_COPY.handoffNoteTitle,
    rule: handoff.theRule,
    facts: handoff.theFacts,
    worth: handoff.worthKnowing,
  };
}

/**
 * D-11 (Dec 9 sweep): a chat conversation stores its first message's first
 * line as the subject, so the row showed the same words twice — cut, then
 * again as the snippet. A chat row shows the first message ONCE, as the
 * subject line (the CSS wraps it on up to two lines); the snippet slot
 * goes empty. A conversation with a real subject (email, Slack) keeps the
 * subject over the first message's snippet, as the prototype's rows draw.
 * The subject-equality check covers chats whose rows predate D-15's longer
 * stored subject and whose first message outgrew the old 60-char cut.
 */
export function chatRowLines(row: Pick<ConversationRow, 'subject' | 'messageStart' | 'fromChat'>): {
  subject: string;
  snippet: string;
} {
  const isChatRow = row.fromChat || row.messageStart.trim() === row.subject.trim();
  return {
    subject: row.subject,
    snippet: isChatRow ? '' : row.messageStart,
  };
}

/** The "Who's on it" rows of the details aside (W-38). */
export interface WhosOnItView {
  label: string;
  rows: { name: string; role: string }[];
}

/**
 * The owner first, then either the suggested teammate ("suggested by Ami")
 * or, once people are looped in, the loop-ins with who looped them (W-38).
 */
export function toWhosOnItView(detail: ConversationDetail): WhosOnItView | null {
  const handoff = detail.handoff;
  if (!handoff) {
    return null;
  }
  const rows: { name: string; role: string }[] = [];
  if (detail.assignedTo) {
    rows.push({ name: firstNameOf(detail.assignedTo.name), role: AMI_COPY.ownerRole });
  }
  if (handoff.loopIns.length > 0) {
    for (const loopIn of handoff.loopIns) {
      rows.push({
        name: firstNameOf(loopIn.loopedInName),
        role: loopIn.actorName
          ? AMI_COPY.loopedInByRole(firstNameOf(loopIn.actorName))
          : AMI_COPY.suggestedByAmiRole,
      });
    }
  } else if (handoff.suggestedTeammate) {
    rows.push({
      name: firstNameOf(handoff.suggestedTeammate.name),
      role: AMI_COPY.suggestedByAmiRole,
    });
  }
  return { label: AMI_COPY.whosOnItLabel, rows };
}

/** The loop-in act's inputs for the reply bar (W-38): who to name, who is in. */
export interface LoopInView {
  suggestedFirstName: string | null;
  /** First names already looped in; non-empty hides the act and shows the line. */
  loopedFirstNames: string[];
}

export function toLoopInView(detail: ConversationDetail): LoopInView | null {
  const handoff = detail.handoff;
  if (!handoff) {
    return null;
  }
  return {
    suggestedFirstName: handoff.suggestedTeammate
      ? firstNameOf(handoff.suggestedTeammate.name)
      : null,
    loopedFirstNames: handoff.loopIns.map((loopIn) => firstNameOf(loopIn.loopedInName)),
  };
}

/**
 * A loop-in's clock time in the thread's log line (W-38), read in the
 * workspace's zone (TZ-1) like the thread's other clocks — a day boundary
 * must not shift with the server's zone. The default 'UTC' keeps the demo
 * workspace's deterministic fake-clock behavior.
 */
export function loopInLogTime(at: Date, timeZone = 'UTC'): string {
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
}

/** The human reply that went out (W-39): the "Sent by ..." chip and status line. */
export interface HumanReplyView {
  who: string;
  time: string;
}

/**
 * The newest outgoing message a person sent — any message whose sender is
 * neither Ami nor an incoming ghost — or null while none has (W-39).
 */
export function toHumanReplyView(
  detail: ConversationDetail,
  timeZone = 'UTC',
): HumanReplyView | null {
  const sent = detail.messages
    .filter(
      (message) =>
        message.direction === 'outgoing' && message.sentBy !== null && message.sentBy !== 'Ami',
    )
    .at(-1);
  if (!sent || !sent.sentBy) {
    return null;
  }
  return { who: firstNameOf(sent.sentBy), time: formatMessageTime(sent.createdAt, timeZone) };
}

/**
 * Whether the customer's newest word is still unanswered (todo_bWWWRJr7,
 * the Dec 10 retest): the thread's answer surface follows WHO SPOKE LAST,
 * never "was a reply ever sent" — a customer follow-up after a person's
 * reply must re-open the reply bar, or the newest message can only be
 * answered by pressing Done. The domain's own open-question rule
 * (latestOpenCustomerMessage, AMI-2) decides: a reply after a customer
 * message closes it, the holding line never does (W-3). Pure.
 */
export function customerSpokeLast(detail: ConversationDetail): boolean {
  // The detail's thread rows carry the resolved sender name (W-16); the
  // domain rule reads the sender type, so the view adapts between them.
  const rows = detail.messages.map((message) => ({
    direction: message.direction,
    body: message.body,
    sentByType: message.sentBy === 'Ami' ? 'ami' : message.sentBy !== null ? 'user' : null,
    isHoldingReply: message.holdingReply,
  }));
  return latestOpenCustomerMessage(rows) !== null;
}
