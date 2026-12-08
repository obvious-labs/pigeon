/**
 * The plan state machine (track 9): Fledgling → Flock trial → Flock →
 * (cancel or failed payment) → Fledgling, with the downgrade locks of
 * W-71/W-74/W-75 — nothing deleted, only the owner and the first joiner
 * keep replying and settings. Pure logic over the subscription row's
 * fields; the service layer persists what these decide.
 */
import type { PlanId } from '@/integrations/billing/types';
import { TRIAL_DAYS } from '@/integrations/billing/types';
import { PLANS } from './plans';

/** The trial's reminder fires 3 days before it ends (W-71). @public — read by the trial-reminder schedule (later package). */
export const TRIAL_REMINDER_DAYS = 3;

/** Why a workspace left Flock; the activity log and emails name it. @public — consumed by the edges (later package). */
export type DowngradeReason = 'trial_ended' | 'payment_failed' | 'cancellation_ran_out';

export interface SubscriptionSnapshot {
  plan: PlanId;
  trialEndsAt: Date | null;
  trialStartedAt: Date | null;
  trialReminderSentAt: Date | null;
  cancelAt: Date | null;
  currentPeriodEnd: Date | null;
  paymentRetryUntil: Date | null;
}

export type TrialStartOutcome =
  { ok: true; trialEndsAt: Date } | { ok: false; code: 'already_trialed' | 'not_on_fledgling' };

/**
 * "Try Flock free for 14 days" (W-69): starts at once, no card, and a
 * workspace gets one trial — `trialStartedAt` set, ever, is the memory of
 * it, so a downgrade does not renew the entitlement.
 */
export function decideTrialStart(
  row: SubscriptionSnapshot,
  now: Date = new Date(),
): TrialStartOutcome {
  if (row.trialStartedAt !== null) return { ok: false, code: 'already_trialed' };
  if (row.plan !== 'fledgling') return { ok: false, code: 'not_on_fledgling' };
  const trialEndsAt = new Date(now);
  trialEndsAt.setUTCDate(trialEndsAt.getUTCDate() + TRIAL_DAYS);
  return { ok: true, trialEndsAt };
}

/** True when the trial has run out without a card (W-71). */
export function isTrialExpired(row: SubscriptionSnapshot, now: Date = new Date()): boolean {
  return row.plan === 'flock_trial' && row.trialEndsAt !== null && row.trialEndsAt <= now;
}

/** True when the trial reminder should fire: 3 days out, once (W-71). */
export function shouldSendTrialReminder(
  row: SubscriptionSnapshot,
  now: Date = new Date(),
): boolean {
  if (row.plan !== 'flock_trial' || row.trialEndsAt === null) return false;
  if (row.trialReminderSentAt !== null) return false;
  const reminderAt = new Date(row.trialEndsAt);
  reminderAt.setUTCDate(reminderAt.getUTCDate() - TRIAL_REMINDER_DAYS);
  return now >= reminderAt;
}

export type DowngradeOutcome =
  { ok: true; plan: PlanId; reason: DowngradeReason } | { ok: false; code: 'already_on_fledgling' };

/**
 * The downgrade (W-71, W-74, W-75): back to Fledgling with nothing deleted.
 * The seat cap drops to 2 and the conversation limit returns; the card row
 * is kept for "Start Flock again" (W-75) — the service leaves it alone.
 */
export function decideDowngrade(row: SubscriptionSnapshot): DowngradeOutcome {
  if (row.plan === 'fledgling') return { ok: false, code: 'already_on_fledgling' };
  const reason: DowngradeReason =
    row.plan === 'flock_trial'
      ? 'trial_ended'
      : row.paymentRetryUntil !== null && row.plan === 'flock'
        ? 'payment_failed'
        : 'cancellation_ran_out';
  return { ok: true, plan: 'fledgling', reason };
}

/**
 * Who keeps a working seat after a downgrade (W-71): the owner and the
 * person who joined first. Everyone else is over Fledgling's 2 seats.
 */
export function lockedOutMemberIds(
  members: readonly { userId: string; role: string; createdAt: Date }[],
  ownerUserId: string,
): string[] {
  const sorted = [...members].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const firstJoiner = sorted.find((m) => m.userId !== ownerUserId);
  const keep = new Set([ownerUserId]);
  if (firstJoiner) keep.add(firstJoiner.userId);
  return sorted.filter((m) => !keep.has(m.userId)).map((m) => m.userId);
}

/** True when this member is locked out of replying and settings (W-71). @public — called by the reply/settings edges (later package). */
export function isMemberLockedOut(
  members: readonly { userId: string; role: string; createdAt: Date }[],
  ownerUserId: string,
  userId: string,
): boolean {
  return lockedOutMemberIds(members, ownerUserId).includes(userId);
}

export type CancelOutcome =
  { ok: true; cancelAt: Date } | { ok: false; code: 'not_on_flock' | 'already_cancelled' };

/**
 * "Cancel Flock" (W-75): runs to the end of the period already paid, is
 * undoable until that day, and keeps the card for "Start Flock again".
 */
export function decideCancel(row: SubscriptionSnapshot, now: Date = new Date()): CancelOutcome {
  if (row.plan !== 'flock') return { ok: false, code: 'not_on_flock' };
  if (row.cancelAt !== null) return { ok: false, code: 'already_cancelled' };
  const cancelAt = row.currentPeriodEnd ?? new Date(now);
  return { ok: true, cancelAt };
}

/** The cancellation can be undone until the day it runs out (W-75). */
export function isCancelUndoable(row: SubscriptionSnapshot, now: Date = new Date()): boolean {
  return row.plan === 'flock' && row.cancelAt !== null && row.cancelAt > now;
}

/** True once a cancellation has run its course and Flock is over (W-75). */
export function hasCancellationRunOut(row: SubscriptionSnapshot, now: Date = new Date()): boolean {
  return row.plan === 'flock' && row.cancelAt !== null && row.cancelAt <= now;
}

/** "Start Flock again" (W-75): from Fledgling, with the kept card. */
export function canRestartFlock(row: SubscriptionSnapshot): boolean {
  return row.plan === 'fledgling';
}

/** The failed-payment retry window: 14 days (W-74). */
export function paymentRetryDeadline(failedAt: Date = new Date()): Date {
  const until = new Date(failedAt);
  until.setUTCDate(until.getUTCDate() + 14);
  return until;
}

/** True when the retry window has closed without a successful payment (W-74). */
export function hasRetryWindowClosed(row: SubscriptionSnapshot, now: Date = new Date()): boolean {
  return row.plan === 'flock' && row.paymentRetryUntil !== null && row.paymentRetryUntil <= now;
}

/** The plan's limits, applied to a row (W-65, W-71). */
export function planLimits(plan: PlanId): { seatLimit: number; conversationLimit: number | null } {
  const plan_ = PLANS[plan];
  return { seatLimit: plan_.seatLimit, conversationLimit: plan_.conversationLimit };
}

/** The days left in a trial, for "9 days left" (W-69). */
export function trialDaysLeft(row: SubscriptionSnapshot, now: Date = new Date()): number | null {
  if (row.plan !== 'flock_trial' || row.trialEndsAt === null) return null;
  const msLeft = row.trialEndsAt.getTime() - now.getTime();
  return Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
}
