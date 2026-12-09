/**
 * The Billing page's banners (T9): the seat-growth, limit, flock-ended
 * and one-shot checkout-return banners, plus the plain-language copy for
 * a provider failure. Split out of billing-view.ts per the audit's
 * oversized-modules table; every export keeps its signature.
 */
import { formatUsd } from '@/core/shared/money';
import { flockTotalCents, PLANS } from '@/core/billing/plans';
import type { ConversationMeter } from '@/core/billing/conversations';

import { cardWords, formatDay, nextPaymentDate } from './format';
import type { BillingBanner, BillingFailureKind, BillingViewInput } from './copy';

/** The seat-growth banner (W-72): a seat count above the newest invoice's means someone joined. */
export function seatAddedBanner(input: BillingViewInput, now: Date): BillingBanner | null {
  const { subscription, invoices, members } = input;
  // listInvoices returns oldest first; the newest is last.
  const newestInvoice = invoices.at(-1);
  if (!newestInvoice || subscription.seatCount <= newestInvoice.seatCount) return null;
  const joiner = [...members].sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())[0];
  if (!joiner) return null;
  return {
    role: 'status',
    title: `${joiner.name} joined`,
    line: `${input.workspaceName} has ${subscription.seatCount} seats now. The next payment, on ${formatDay(nextPaymentDate(subscription, now))}, is ${formatUsd(flockTotalCents(subscription.seatCount))}. There is no charge for the rest of this month.`,
    action: null,
  };
}

/** The Fledgling limit banners (W-66): near the cap a count-down, past it Ami's pause. */
export function limitBanner(meter: ConversationMeter): BillingBanner | null {
  if (meter.state === 'notice') {
    return {
      role: 'status',
      title: `${meter.notice.left} conversations left this month.`,
      line: `The count starts again on ${meter.notice.resetsOn}. Flock has no limit, and the first 14 days are free.`,
      action: { kind: 'start_trial', words: 'Try Flock free for 14 days', tone: 'primary' },
    };
  }
  if (meter.state === 'over_limit') {
    return {
      role: 'status',
      title: "This month's 100 conversations are used.",
      line: meter.notice.text,
      action: { kind: 'start_trial', words: 'Try Flock free for 14 days', tone: 'primary' },
    };
  }
  return null;
}

/** The "Flock ended" banner (W-75): Fledgling with the card kept for restart. */
export function flockEndedBanner(input: BillingViewInput, now: Date): BillingBanner | null {
  if (!input.card) return null;
  // The keepers of a working seat (W-71): the owner and the person who joined first.
  const sorted = [...input.members].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  const owner = sorted.find((member) => member.role === 'owner');
  const firstJoiner = sorted.find((member) => member.userId !== owner?.userId);
  const keepers =
    owner && firstJoiner && input.members.length > PLANS.fledgling.seatLimit
      ? `only ${owner.name} and ${firstJoiner.name} can reply or change settings until Flock is back.`
      : 'everyone keeps their seat.';
  return {
    role: 'status',
    title: `Flock ended on ${formatDay(input.subscription.currentPeriodEnd ?? now)}.`,
    line: `${input.workspaceName} is on Fledgling now, and nothing was deleted. Fledgling has 2 seats and your team has ${input.members.length} people, so everyone can read, but ${keepers}`,
    action: { kind: 'restart', words: 'Start Flock again', tone: 'primary' },
  };
}

/** The one-shot banners a checkout return draws (W-70, W-74, W-80). */
export function eventBannerFor(input: BillingViewInput, nextDay: string): BillingBanner | null {
  if (!input.event || !input.card) return null;
  const total = formatUsd(flockTotalCents(Math.max(1, input.subscription.seatCount)));
  if (input.event === 'card_added') {
    return {
      role: 'status',
      title: 'Card added',
      line: `${cardWords(input.card)} is on file. The first payment is ${total} on ${nextDay}.`,
      action: null,
    };
  }
  if (input.event === 'card_changed') {
    return {
      role: 'status',
      title: 'Card changed',
      line: `${cardWords(input.card)} is on file. The next payment, ${total} on ${nextDay}, goes on it.`,
      action: null,
    };
  }
  // payment_fixed (W-74): the retried invoice's row carries the day it settled
  // (the newest settled one, since listInvoices returns oldest first).
  const settled = input.invoices
    .filter((invoice) => invoice.status === 'paid' && invoice.paidAt)
    .at(-1);
  return {
    role: 'status',
    title: 'Payment went through',
    line: `${cardWords(input.card)} paid the ${settled ? formatUsd(settled.amountCents) : ''} due from ${settled ? formatDay(settled.periodStart) : ''}. Flock carries on, and the next payment is on ${nextDay}.`,
    action: null,
  };
}

/**
 * The plain-language banner a provider failure draws (W-70, W-74, W-80):
 * what happened in Pigeon's words, what is and is not true, and the next
 * step — never a silent 500.
 */
export function billingFailureBanner(kind: BillingFailureKind): { title: string; line: string } {
  switch (kind) {
    case 'checkout_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Nothing was charged and your plan is unchanged. Try again in a moment; if it keeps failing, write to us and we will sort it.',
      };
    case 'cancel_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Your cancellation did not go through, and nothing was changed. Flock carries on as it was. Try again in a moment.',
      };
    case 'resume_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Flock is still set to cancel at the day already paid for — nothing was changed. Try again in a moment.',
      };
  }
}
