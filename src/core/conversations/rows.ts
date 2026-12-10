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
export type StatusChip = 'Ami drafted' | 'Needs you' | 'Sent by Ami' | `Sent by ${string}`;

/** The inputs a chip is derived from (see the module comment). */
export interface StatusInputs {
  hasActiveDraft: boolean;
  lastOutgoingSender: 'ami' | 'user' | null;
  /** The sender's name, when the last outgoing reply was a person's (U-21). */
  lastOutgoingSenderName?: string | null;
  /**
   * The thread sits handed to a person — in the Needs a human hole, or
   * carrying a step-back reason — and their reply is not the last word.
   */
  handedOff: boolean;
}

/**
 * Draft beats reply (a new draft after a sent reply still waits on a
 * person); a sent reply beats the untouched default. A handed-off thread
 * whose last outgoing is Ami's promise line reads "Needs you": the promise
 * is not an answer, and a person still owes the reply (W-3). A snooze is
 * not a chip — a snoozed row shows "Snoozed until ..." in its snippet.
 */
export function deriveStatusChip(input: StatusInputs): StatusChip {
  if (input.hasActiveDraft) {
    return 'Ami drafted';
  }
  if (input.lastOutgoingSender === 'user') {
    // U-21: the chip names the person who actually sent the reply. A
    // person row whose user record is gone (message.sent_by_user_id is
    // ON DELETE SET NULL) stays truthful with the generic words.
    return input.lastOutgoingSenderName
      ? `Sent by ${firstNameOf(input.lastOutgoingSenderName)}`
      : 'Sent by a teammate';
  }
  if (input.lastOutgoingSender === 'ami' && input.handedOff) {
    return 'Needs you';
  }
  if (input.lastOutgoingSender === 'ami') {
    return 'Sent by Ami';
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

/** Maps a joined data-access row onto the display shape. The handoff hole's
 * id (resolved by the caller when it matters) lets a row sitting in Needs a
 * human read as handed-off even without a step-back reason (W-3). */
export function toConversationRow(raw: QueueRowRaw, handoffPigeonholeId?: string): ConversationRow {
  return {
    id: raw.conversation.id,
    pigeonholeId: raw.conversation.pigeonholeId,
    customerName: displayCustomerName(raw.customerName),
    at: raw.conversation.lastMessageAt,
    subject: raw.conversation.subject,
    messageStart: raw.messageStart ?? '',
    chip: deriveStatusChip({
      hasActiveDraft: raw.hasActiveDraft,
      lastOutgoingSender: toSenderKind(raw.lastOutgoingSender),
      lastOutgoingSenderName: raw.lastOutgoingSenderName,
      handedOff:
        raw.conversation.handoffReason !== null ||
        (handoffPigeonholeId !== undefined &&
          raw.conversation.pigeonholeId === handoffPigeonholeId),
    }),
    reasonChip: handoffReasonChip(raw.conversation.handoffReason),
    snoozedUntil: raw.conversation.snoozedUntil,
  };
}
