/**
 * Server-side display mappers: core's dated shapes become the finished
 * strings the client screens render. Pages call these, so the server and
 * the client never disagree about a time.
 */
import type { ConversationDetail, CustomerSummary } from '@/core/conversations/detail';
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
        context: message.holdingReply ? HOLDING_REPLY_CONTEXT : undefined,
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
