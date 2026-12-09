/**
 * Conversation metering (W-66, W-67): the count per month on Fledgling,
 * the 80-used notice, and the past-100 behavior — messages still arrive,
 * nothing is lost or hidden, but Ami stops sorting and drafting until the
 * count resets on the first of the month or the workspace moves to Flock.
 * Pure logic; the service layer counts and persists.
 */
import type { PlanId } from '@/integrations/billing/types';

/** Fledgling's monthly conversation limit (W-65). @public — read by the inbox notice (later package). */
export const FLEDGLING_CONVERSATION_LIMIT = 100;

/** The notice threshold: at 80 used, say how many are left (W-66). @public — read by the inbox notice (later package). */
export const CONVERSATION_NOTICE_THRESHOLD = 80;

export type ConversationMeter =
  | {
      state: 'ok';
      used: number;
      limit: number;
      /** Null until 80 used; then the words W-66 names. */
      notice: null;
    }
  | {
      state: 'notice';
      used: number;
      limit: number;
      /** "16 conversations left this month." (W-66). */
      notice: { left: number; resetsOn: string };
    }
  | {
      state: 'over_limit';
      used: number;
      limit: number;
      /** The one-line inbox notice (W-67). */
      notice: { text: string; resetsOn: string };
    }
  | {
      state: 'unlimited';
      used: number;
      limit: null;
      notice: null;
    };

/** The day the count starts again: the first of next month, UTC (W-67). */
export function nextResetDate(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** "December 1" — the reset day as the screens show it (W-66). */
export function formatResetDate(resetAt: Date): string {
  return resetAt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/**
 * The meter for a workspace (W-66, W-67). Flock and the trial have no
 * limit; Fledgling counts, warns at 80, and stops Ami — not the inbox —
 * past 100.
 *
 * Note: `notice.text` on the over-limit state is the billing page's own
 * wording; the inbox draws the prototype's #inbox-limit-reached words via
 * `overLimitInboxNotice`.
 */
export function conversationMeter(input: {
  plan: PlanId;
  conversationsUsed: number;
  now?: Date;
}): ConversationMeter {
  const { plan, conversationsUsed } = input;
  const now = input.now ?? new Date();
  if (plan === 'flock' || plan === 'flock_trial' || plan === 'airforce') {
    return { state: 'unlimited', used: conversationsUsed, limit: null, notice: null };
  }
  const limit = FLEDGLING_CONVERSATION_LIMIT;
  const resetsOn = formatResetDate(nextResetDate(now));
  if (conversationsUsed >= limit) {
    return {
      state: 'over_limit',
      used: conversationsUsed,
      limit,
      notice: {
        text: 'Every message still arrives, but Ami is not sorting or drafting new conversations until the count starts again.',
        resetsOn,
      },
    };
  }
  if (conversationsUsed >= CONVERSATION_NOTICE_THRESHOLD) {
    return {
      state: 'notice',
      used: conversationsUsed,
      limit,
      notice: { left: limit - conversationsUsed, resetsOn },
    };
  }
  return { state: 'ok', used: conversationsUsed, limit, notice: null };
}

/** The over-limit inbox notice (W-67), drawn the way #inbox-limit-reached does. */
export interface OverLimitNotice {
  head: string;
  line: string;
  /** Where the upgrade lives, and its words. */
  href: string;
  action: string;
}

/**
 * The over-limit inbox notice (W-67): what stopped, the promise that
 * messages still arrive, the day the count starts again, and the way
 * out — the prototype's words, not a paraphrase. Null for every other
 * meter state.
 */
export function overLimitInboxNotice(meter: ConversationMeter): OverLimitNotice | null {
  if (meter.state !== 'over_limit') return null;
  return {
    head: `This month's ${meter.limit} conversations are used.`,
    line: `New messages still arrive. Ami sorts and drafts them again on ${meter.notice.resetsOn}.`,
    href: '/billing',
    action: 'Try Flock free for 14 days',
  };
}

/**
 * Whether Ami may sort and draft a new conversation right now (W-67).
 * Messages always arrive; only Ami's work waits.
 */
export function canAmiWork(input: { plan: PlanId; conversationsUsed: number }): boolean {
  const meter = conversationMeter(input);
  return meter.state !== 'over_limit';
}

/** Whether a new conversation counts against the limit (W-67). */
export function shouldCountConversation(input: { plan: PlanId }): boolean {
  return input.plan === 'fledgling';
}
