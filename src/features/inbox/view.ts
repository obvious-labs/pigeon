/**
 * Server-side display mappers: core's dated shapes become the finished
 * strings the client screens render. Pages call these, so the server and
 * the client never disagree about a time.
 */
import type { ConversationDetail, CustomerSummary } from '@/core/conversations/detail';
import { AMI_COPY, factSourceLabel } from '@/core/ami/copy';
import { draftSettingLine, amiMayDraft } from '@/core/ami/autonomy';
import {
  channelLabel,
  formatCustomerSince,
  formatMessageTime,
  formatRowTime,
  formatSnoozedUntil,
} from '@/core/conversations/format';
import type { ConversationRow } from '@/core/conversations/rows';

import { chipToneFor } from './chip-tone';
import { HOLDING_REPLY_CONTEXT } from '@/core/conversations/copy';
import { markerForHole } from './holes';
import type { ChipTone } from '../../../design/system/components/Chip';
import type { MarkerKind } from '../../../design/system/components/Marker';

/** One queue row, fully display-ready (W-15). */
export interface QueueRowView {
  id: string;
  href: string;
  /** The row's accessible name: "name in Pigeonhole. Subject. Chip. Time." */
  label: string;
  name: string;
  markerKind: MarkerKind;
  markerTitle: string;
  time: string;
  subject: string;
  snippet: string;
  chipLabel: string;
  chipTone: ChipTone;
}

export function toQueueRowView(
  row: ConversationRow,
  hole: { name: string; nameKey: string },
  now: Date,
): QueueRowView {
  const time = formatRowTime(row.at, now);
  const snoozedUntil =
    row.snoozedUntil !== null && row.snoozedUntil.getTime() > now.getTime()
      ? row.snoozedUntil
      : null;
  // The prototype's #inbox-snoozed row keeps the message snippet and turns
  // the chip into the snooze's words: "Snoozed until tomorrow, 9:00 AM".
  const chipLabel = snoozedUntil
    ? `Snoozed until ${formatSnoozedUntil(snoozedUntil, now)}`
    : row.chip;
  return {
    id: row.id,
    href: `/inbox/${hole.nameKey}/${row.id}`,
    label: `${row.customerName} in ${hole.name}. ${row.subject}. ${chipLabel}. ${time}.`,
    name: row.customerName,
    markerKind: markerForHole(hole.nameKey),
    markerTitle: hole.name,
    time,
    subject: row.subject,
    snippet: row.messageStart,
    chipLabel,
    chipTone: snoozedUntil ? 'neutral' : chipToneFor(row.chip),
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

export function toThreadMessageViews(detail: ConversationDetail): ThreadMessageView[] {
  return detail.messages.map((message) => {
    const time = formatMessageTime(message.createdAt);
    const via = `via ${channelLabel(message.channel)}`;
    // The message table stores 'incoming'/'outgoing'.
    if (message.direction !== 'outgoing') {
      return {
        who: detail.customer.name,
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
            ? AMI_COPY.approvedByContext(firstName(message.approvedBy))
            : undefined,
        time,
        body: message.body,
        from: 'ami',
      };
    }
    return {
      who: message.sentBy ?? 'Team',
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
  /** W-23: Ami's draft waits for approval. */
  | {
      kind: 'ready';
      draftId: string;
      setting: string;
      body: string;
      refundOffer: string | null;
      approveChecked: boolean;
    }
  /** W-28/W-33: the hole paused Ami — the header stays, the body becomes
   * the pause note, and the actions go. */
  | { kind: 'paused'; setting: string }
  /** W-24/W-25: approved, holding the undo window — the banner reads sent. */
  | { kind: 'sending'; draftId: string; body: string; undoSeconds: number | null }
  /** W-24: gone out. The refund notice stands alone when a refund was approved. */
  | { kind: 'sent'; refundNotice: { title: string; words: string } | null }
  /** W-31: Gmail refused the send; the draft stays with a Try again action. */
  | {
      kind: 'failed';
      draftId: string;
      setting: string;
      body: string;
      refundOffer: string | null;
      approveChecked: boolean;
    }
  /** W-27: the person took it — Ami's draft is set aside, the composer opens. */
  | { kind: 'taken'; line: string; composer: { label: string; note: string } | null };

/** The evidence card's rows: what Ami checked, with the source's label (W-22). */
export interface EvidenceView {
  title: string;
  rows: { source: string; text: string }[];
}

export function toEvidenceView(facts: { source: string; text: string }[]): EvidenceView | null {
  if (facts.length === 0) {
    return null;
  }
  return {
    title: AMI_COPY.evidenceTitle,
    rows: facts.map((fact) => ({ source: factSourceLabel(fact.source), text: fact.text })),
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

  if (draft.status === 'draft' || draft.status === 'failed') {
    // W-28/W-33: a hole at Never Ami or No reply keeps the draft card's
    // header but swaps the body for the pause note and drops the actions —
    // Ami may not act there, and the person writes the reply instead.
    if (paused && draft.senderType === 'ami') {
      return { kind: 'paused', setting };
    }
    return {
      kind: draft.status === 'draft' ? 'ready' : 'failed',
      draftId: draft.id,
      setting,
      body: draft.body,
      refundOffer,
      approveChecked: draft.refundApproved,
    };
  }
  if (draft.status === 'pending_send' || draft.status === 'sending') {
    const undoSeconds = draft.undoDeadline
      ? Math.max(0, Math.ceil((draft.undoDeadline.getTime() - Date.now()) / 1000))
      : null;
    return { kind: 'sending', draftId: draft.id, body: draft.body, undoSeconds };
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
        label: AMI_COPY.composerLabel(firstName(detail.customer.name)),
        note: AMI_COPY.composerNote(firstName(personName)),
      },
    };
  }
  // sent: the thread carries the message; the refund notice stands alone.
  return {
    kind: 'sent',
    refundNotice:
      draft.refundApproved && draft.refundAmountCents !== null
        ? {
            title: AMI_COPY.refundDoneTitle(draft.refundAmountCents / 100),
            words: AMI_COPY.refundDoneWords(firstName(detail.customer.name)),
          }
        : null,
  };
}

export function firstNameOf(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

/**
 * The header's assignee chip (W-16): "Assigned to <first name>", the
 * prototype's exact words, or null when no one is assigned.
 */
export function assigneeChipOf(assigneeName: string | null): string | null {
  return assigneeName ? `Assigned to ${firstNameOf(assigneeName)}` : null;
}

function firstName(name: string): string {
  return firstNameOf(name);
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

/** The customer panel's facts, with the prototype's "Not checked yet" rows (W-16). */
export function customerFactRows(customer: CustomerSummary): { label: string; value: string }[] {
  return [
    { label: 'Company', value: customer.company ?? 'Not checked yet' },
    { label: 'Plan', value: customer.plan ?? 'Not checked yet' },
    {
      label: 'Customer since',
      value: customer.customerSince
        ? formatCustomerSince(customer.customerSince)
        : 'Not checked yet',
    },
    { label: 'Conversations', value: String(customer.conversationCount) },
  ];
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
