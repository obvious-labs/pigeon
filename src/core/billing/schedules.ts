/**
 * The billing schedules (decision 0007): the three recurring jobs Vercel
 * cron runs, one function per job, each composed only of the billing
 * domain's merged pieces — the state machine's decisions, the billing
 * data access, and the adapters. Every job is idempotent, because cron
 * delivery is at-least-once: a second run finds the work already done.
 * The routes in src/app/api/cron check the bearer secret and call one of
 * these; tests pass the emulated doubles, the app resolves the mode.
 */
import {
  listCancelledFlockSubscriptions,
  listFlockSubscriptionsInRetry,
  listFlockTrialSubscriptions,
  listTrialReminderCandidates,
  resetConversationCounts,
  updateSubscription,
} from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import { getEnv } from '@/env';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import type { BillingAdapter } from '@/integrations/billing/types';
import { resolveAdapterMode } from '@/integrations/modes';
import { renderEmail } from '@/emails/render';
import { TrialEndingEmail } from '@/emails/pigeon';
import { downgradeToFledgling, snapshotOf } from './service';
import { formatUsd } from '@/core/shared/money';
import { flockTotalCents } from './plans';
import { formatResetDate } from './conversations';
import {
  hasCancellationRunOut,
  hasRetryWindowClosed,
  isTrialExpired,
  shouldSendTrialReminder,
} from './state-machine';

/** The email connector a cron run uses when no test supplies one. */
function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

export interface MonthlyResetResult {
  /** Workspaces whose count returned to zero; a second run reports 0. */
  workspacesReset: number;
}

/**
 * The monthly conversation-count reset (W-67): the meter starts again on
 * the first of the month, UTC, for every workspace at once.
 */
export async function resetMonthlyConversations(
  db: AnyDb,
  now: Date = new Date(),
): Promise<MonthlyResetResult> {
  const reset = await resetConversationCounts(db, now);
  return { workspacesReset: reset.length };
}

export interface TrialReminderContext {
  /** This environment's base URL, for the email's "Add a card" link. */
  appUrl: string;
}

export interface TrialRemindersResult {
  /** The workspaces reminded in this run; a repeat run reports none. */
  reminded: string[];
  /** The workspaces whose send failed; the marker stays unset and the
   *  next run retries. Never silently dropped (venue investigation). */
  failed: string[];
}

/**
 * The trial-ending reminder (W-71): three days before a trial ends, the
 * owner gets the "Add a card" email — once, recorded by
 * `trialReminderSentAt` so a second run cannot send it again.
 */
export async function sendTrialReminders(
  db: AnyDb,
  context: TrialReminderContext,
  email: EmailConnector = defaultEmailConnector(),
  now: Date = new Date(),
): Promise<TrialRemindersResult> {
  // The owner is the person the trial belongs to (W-76): the member row
  // with the owner role, whose user row carries the email.
  const rows = await listTrialReminderCandidates(db);

  const reminded: string[] = [];
  const failed: string[] = [];
  for (const row of rows) {
    const snapshot = snapshotOf(row.subscription);
    if (!shouldSendTrialReminder(snapshot, now)) continue;
    const trialEndsAt = row.subscription.trialEndsAt;
    if (trialEndsAt === null) continue;
    const seats = Math.max(1, row.subscription.seatCount);
    const endDate = formatResetDate(trialEndsAt);
    const rendered = await renderEmail(
      TrialEndingEmail({
        workspaceName: row.workspaceName,
        planName: 'Flock',
        seats,
        monthlyPrice: formatUsd(flockTotalCents(seats)),
        endDate,
        firstPaymentDate: endDate,
        addCardUrl: `${context.appUrl}/billing`,
      }),
    );
    try {
      await email.send({
        from: 'Pigeon <hello@trypigeon.app>',
        to: row.ownerEmail,
        subject: `Your Flock trial ends on ${endDate}`,
        html: rendered.html,
        text: rendered.text,
      });
    } catch (error) {
      // A failed send must be loud: the row keeps its unsent marker, the
      // failure lands in the cron log and in this result, and the next run
      // retries. A silent swallow would look like a reminder nobody got —
      // and on the venue the emulated connector accepts every send without
      // real delivery, so this log line is the only visible trace.
      console.error(`[billing] trial reminder to ${row.ownerEmail} failed:`, error);
      failed.push(row.subscription.organizationId);
      continue;
    }
    await updateSubscription(db, row.subscription.organizationId, { trialReminderSentAt: now });
    reminded.push(row.subscription.organizationId);
  }
  return { reminded, failed };
}

export interface RetryExpiryResult {
  /** The workspaces downgraded in this run; a repeat run reports none. */
  downgraded: string[];
}

/**
 * The payment-retry expiry (W-74): when the 14-day retry window closes
 * without a successful payment, the workspace goes back to Fledgling —
 * nothing deleted, the card kept for "Start Flock again". The adapter
 * rides along so each downgrade also cancels the subscription at Stripe
 * (B-1): the local row alone stopped meaning Stripe stopped billing.
 */
export async function expirePaymentRetries(
  db: AnyDb,
  billing: BillingAdapter,
  now: Date = new Date(),
): Promise<RetryExpiryResult> {
  const rows = await listFlockSubscriptionsInRetry(db);
  const downgraded: string[] = [];
  for (const row of rows) {
    if (!hasRetryWindowClosed(snapshotOf(row), now)) continue;
    const decision = await downgradeToFledgling(db, billing, row.organizationId);
    if (decision.ok) downgraded.push(row.organizationId);
  }
  // W-75: a cancelled Flock whose paid-through day has passed goes back to
  // Fledgling in the same daily run — the one writer of that transition,
  // so "Flock ended on <day>" appears by the next cron tick (06:00 UTC)
  // or on a checker's on-demand run. The card row is kept (W-75's
  // "Start Flock again"), and resume still works until the day runs out.
  const cancelled = await listCancelledFlockSubscriptions(db);
  for (const row of cancelled) {
    if (!hasCancellationRunOut(snapshotOf(row), now)) continue;
    const decision = await downgradeToFledgling(db, billing, row.organizationId);
    if (decision.ok) downgraded.push(row.organizationId);
  }
  // Expired Flock trials downgrade in the same daily run (W-71): the trial
  // that ended without a card moves to Fledgling here, so no page keeps
  // saying "0 days left in the Flock trial" after the trial is over. The
  // trial-reminders path only emails; this run owns the state change. The
  // same downgrade cancels a trial-with-card subscription Stripe had
  // already converted to active (B-1's webhook half keeps the row on paid
  // Flock instead — the two fixes meet here).
  const trials = await listFlockTrialSubscriptions(db);
  for (const row of trials) {
    if (!isTrialExpired(snapshotOf(row), now)) continue;
    const decision = await downgradeToFledgling(db, billing, row.organizationId);
    if (decision.ok) downgraded.push(row.organizationId);
  }
  return { downgraded };
}
