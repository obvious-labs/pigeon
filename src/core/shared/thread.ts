/**
 * Thread state for draft grounding (AMI-2, PR #285 retest): the draft must
 * answer the customer's latest UNANSWERED message, not re-answer a question
 * a person already replied to later in the same thread. Pure and layer
 * neutral (core/shared): db, core and integrations may all import it.
 */

/**
 * The shape of a message row this module reads. Structural on purpose: the
 * Drizzle rows from listMessages satisfy it, and no layer rule is stretched
 * to import the schema here.
 */
export interface ThreadMessageLike {
  direction: string;
  body: string;
  /** 'user' or 'ami' on outgoing rows; null on incoming. */
  sentByType: string | null;
  /**
   * The holding line (W-3): Ami's voice but explicitly NOT an answer, so
   * it never closes a customer question.
   */
  isHoldingReply?: boolean | null;
}

/**
 * Whether this row is a reply that actually went out to the customer: a
 * person's send (the retest's case), an Ami reply a person approved (W-24),
 * or an Ami send-alone at Send autonomy — any of them answered the
 * customer's question, so the draft must not re-answer it. The holding
 * line is Ami's voice but not an answer (W-3, AL-7), so it never counts.
 */
function isReplyToCustomer(row: ThreadMessageLike): boolean {
  return row.direction === 'outgoing' && !row.isHoldingReply;
}

/**
 * The newest customer message with no reply after it, or null when every
 * customer message is answered (or the thread has none). Rows come oldest
 * first, the way listMessages orders them.
 *
 * Walking newest to oldest and counting the replies already seen gives
 * each incoming message its own answer state: a question with a reply
 * after it stays answered even when an older one does not.
 */
export function latestOpenCustomerMessage<T extends ThreadMessageLike>(rows: T[]): T | null {
  let repliedAfter = false;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!;
    if (isReplyToCustomer(row)) {
      repliedAfter = true;
      continue;
    }
    if (row.direction === 'incoming' && !repliedAfter) {
      return row;
    }
  }
  return null;
}

/**
 * The words Ami reads (audit A-4, build-owner W-7): the conversation's
 * subject plus the FULL thread as a transcript — every message in order,
 * labeled by who wrote it. Sorted out of core/ami/answer.ts so both draft
 * paths (the answer pipeline and the visitor chat) build the same words
 * from one message read.
 */
export function transcriptFromRows(
  subject: string,
  rows: Array<ThreadMessageLike & { direction: string }>,
): string {
  if (rows.length === 0) {
    return subject;
  }
  const transcript = rows
    .map((row) => {
      const who =
        row.direction === 'incoming'
          ? 'Customer'
          : row.sentByType === 'user'
            ? 'Support person'
            : 'Ami';
      return `${who}: ${row.body}`;
    })
    .join('\n\n');
  return `${subject}\n\n${transcript}`;
}
