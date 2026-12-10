/**
 * The queue row: the exact shape W-15 names — customer, time, subject, the
 * start of the message, and a status chip. The chip labels are the four the
 * criteria name; every chip is derived from a draft, a reply's sender, or a
 * snooze (the seed spec states this derivation).
 */
import type { QueueRowRaw } from '@/data-access/queue';
import { AMI_COPY } from '@/core/ami/copy';
import { firstNameOf } from '@/core/shared/names';

import { displayCustomerName } from './format';

/**
 * The status chips of W-15, as the prototypes render them. A person's
 * reply chips "Sent by" plus the sender's own first name (U-21): the
 * seed's Wren stays "Sent by Wren", and Imani's reply reads "Sent by
 * Imani" — the row never pins a name the thread does not carry.
 */
export type StatusChip =
  'Ami drafted' | 'Needs you' | 'Sent by Ami' | 'Ami stepped back' | `Sent by ${string}`;

/** The inputs a chip is derived from (see the module comment). */
export interface StatusInputs {
  hasActiveDraft: boolean;
  lastOutgoingSender: 'ami' | 'user' | null;
  /** The sender's name, when the last outgoing reply was a person's (U-21). */
  lastOutgoingSenderName?: string | null;
  /**
   * True when that reply is Ami's holding line — Ami's voice, but a step
   * back, not an answer (AL-7). Checked only when the sender is Ami.
   */
  lastOutgoingIsHolding?: boolean | null;
}

/**
 * Draft beats reply (a new draft after a sent reply still waits on a
 * person); a sent reply beats the untouched default. A snooze is not a
 * chip — a snoozed row shows "Snoozed until ..." in its snippet.
 */
export function deriveStatusChip(input: StatusInputs): StatusChip {
  if (input.hasActiveDraft) {
    return 'Ami drafted';
  }
  if (input.lastOutgoingSender === 'ami') {
    // AL-7: the holding line is Ami's voice but not an answer — the list
    // must not mistake a handoff for a send while scanning.
    return input.lastOutgoingIsHolding ? 'Ami stepped back' : 'Sent by Ami';
  }
  if (input.lastOutgoingSender === 'user') {
    // U-21: the chip names the person who actually sent the reply. A
    // person row whose user record is gone (message.sent_by_user_id is
    // ON DELETE SET NULL) stays truthful with the generic words.
    return input.lastOutgoingSenderName
      ? `Sent by ${firstNameOf(input.lastOutgoingSenderName)}`
      : 'Sent by a teammate';
  }
  return 'Needs you';
}

/** One conversation as the queue and Find render it (W-15, W-19). */
export interface ConversationRow {
  id: string;
  pigeonholeId: string;
  customerName: string;
  /** The conversation's most recent activity — the row's time. */
  at: Date;
  subject: string;
  /** The thread's first message, trimmed for the snippet. */
  messageStart: string;
  chip: StatusChip;
  /** Why Ami stepped back, chip-worded (W-34); null on ordinary rows. */
  reasonChip: string | null;
  /** Set while snoozed; the row shows "Snoozed until ..." (W-17). */
  snoozedUntil: Date | null;
  /**
   * A chat-widget conversation (D-11): its stored subject is the first
   * message's first line, so the row shows that message once, as the
   * subject, and renders no snippet. Email and Slack rows keep the
   * subject-over-snippet shape the prototype draws.
   */
  fromChat: boolean;
}

/**
 * The raw SQL sender value narrowed to the two senders that set a chip;
 * anything else (an unexpected value) reads as no sender.
 */
function toSenderKind(sender: string | null): 'ami' | 'user' | null {
  if (sender === 'ami' || sender === 'user') {
    return sender;
  }
  return null;
}

/**
 * The handoff reason's chip words (W-34): Contract question, Upset twice,
 * Legal and security. An unknown reason value words no chip — never a
 * guessed one.
 */
function handoffReasonChip(reason: string | null): string | null {
  if (reason === null) {
    return null;
  }
  return AMI_COPY.handoffReasonChip[reason] ?? null;
}

/** Maps a joined data-access row onto the display shape. */
export function toConversationRow(raw: QueueRowRaw): ConversationRow {
  const chip = deriveStatusChip({
    hasActiveDraft: raw.hasActiveDraft,
    lastOutgoingSender: toSenderKind(raw.lastOutgoingSender),
    lastOutgoingSenderName: raw.lastOutgoingSenderName,
    lastOutgoingIsHolding: raw.lastOutgoingIsHolding,
  });
  const reason = handoffReasonChip(raw.conversation.handoffReason);
  return {
    id: raw.conversation.id,
    pigeonholeId: raw.conversation.pigeonholeId,
    customerName: displayCustomerName(raw.customerName),
    at: raw.conversation.lastMessageAt,
    subject: raw.conversation.subject,
    messageStart: raw.messageStart ?? '',
    chip,
    // AL-7: on a holding-line row the status chip already says "Ami
    // stepped back" — the ami_stepped_back reason chip would repeat the
    // row's own words as a second chip beside it. One chip per story:
    // the reason chip renders only when it adds words the status chip
    // lacks (a "Contract question" beside the step-back still does).
    reasonChip: reason === chip ? null : reason,
    snoozedUntil: raw.conversation.snoozedUntil,
    // The visitor token exists on chat-widget conversations only (C-6) —
    // the data's own marker of "this row's subject is its first message".
    fromChat: raw.conversation.visitorToken !== null,
  };
}
