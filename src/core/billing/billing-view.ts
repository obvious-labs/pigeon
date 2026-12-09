/**
 * The Billing page's drawn states (T9): the prototype's thirteen states
 * derived purely from the subscription row, the card, the invoices and the
 * roster. Every word is the prototype's (design/prototypes/billing.html,
 * drawn for dec7) — this module owns them so tests can assert them and the
 * page component only renders what is here. No dates or amounts are
 * invented: each is computed from the row the way the domain charges it.
 */
import { snapshotOf } from '@/core/billing/service';
import { formatUsd } from '@/core/shared/money';
import { flockTotalCents } from '@/core/billing/plans';
import { conversationMeter } from '@/core/billing/conversations';
import { formatDay, nextPaymentDate, trialDaysLeftOf } from './format';
import {
  fledglingCard,
  flockCancelledCard,
  flockPaidCard,
  flockPastDueCard,
  flockTrialCard,
  invoiceView,
  planCardFor,
  sideCards,
  type BillingFact,
  type BillingView,
  type BillingViewInput,
  type Derived,
} from './copy';
import { eventBannerFor, flockEndedBanner, limitBanner, seatAddedBanner } from './banners';

export function billingView(input: BillingViewInput): BillingView {
  const now = input.now ?? new Date();
  const row = input.subscription;
  const snap = snapshotOf(row);
  const derived: Derived = {
    row,
    snap,
    now,
    total: formatUsd(flockTotalCents(Math.max(1, row.seatCount))),
    seatStat: { value: String(row.seatCount), label: 'seats in use' },
    card: input.card,
  };
  const side = sideCards(row.plan);
  const owner = input.viewerRole === 'owner';

  // A non-owner reads the plan; the actions, the invoices and the card stay
  // with the workspace's billing manager (W-76). The card is the workspace's
  // real plan state, with the actions and facts that touch money stripped.
  if (!owner) {
    const card = planCardFor(derived, input);
    const firstName = input.manager.name.split(' ')[0];
    const managedBy: BillingFact = {
      term: 'Managed by',
      description: `${input.manager.name}. Ask ${firstName} to change the plan or the card.`,
    };
    return {
      kind: 'managed',
      planCard: { ...card, actions: [], facts: [managedBy] },
      side,
      managedBy,
    };
  }

  if (row.plan === 'flock') {
    const openInvoice = input.invoices.find((invoice) => invoice.status !== 'paid');
    const nextDay = formatDay(nextPaymentDate(row, now));

    // Past due (W-74): a retry window is open and an invoice did not go through.
    if (row.paymentRetryUntil && openInvoice) {
      return {
        kind: 'owner',
        banner: {
          role: 'status',
          title: "Your last payment didn't go through.",
          line: `The card ending ${input.card?.last4 ?? '····'} was declined on ${formatDay(openInvoice.periodStart)}. Pigeon keeps working and tries again until ${formatDay(row.paymentRetryUntil)}. After that, ${input.workspaceName} moves to Fledgling.`,
          action: null,
        },
        planCard: flockPastDueCard(derived, openInvoice),
        invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
        side,
      };
    }

    // Cancelled, not yet over (W-75): Flock runs to the day already paid for.
    if (snap.cancelAt && snap.cancelAt > now) {
      return {
        kind: 'owner',
        banner: {
          role: 'status',
          title: `Flock ends on ${formatDay(snap.cancelAt)}.`,
          line: `After that, ${input.workspaceName} moves to Fledgling: 100 conversations a month and 2 seats. Nothing is deleted.`,
          action: { kind: 'resume', words: 'Keep Flock', tone: 'primary' },
        },
        planCard: flockCancelledCard(derived, snap.cancelAt),
        invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
        side,
      };
    }

    // Paid and riding (W-64): the plan card, the invoices, the seats.
    return {
      kind: 'owner',
      banner: eventBannerFor(input, nextDay) ?? seatAddedBanner(input, now),
      planCard: flockPaidCard(derived),
      invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
      side,
    };
  }

  if (row.plan === 'flock_trial') {
    const daysLeft = trialDaysLeftOf(snap, now);
    const endDay = row.trialEndsAt ? formatDay(row.trialEndsAt) : '';
    return {
      kind: 'owner',
      banner: null,
      planCard: flockTrialCard(derived, daysLeft, endDay),
      invoices: {
        empty: `No invoices yet. The first comes on ${endDay}, if you add a card.`,
      },
      side,
    };
  }

  // Fledgling (W-65, W-66, W-71, W-75): the free plan, the meter, and —
  // when a kept card is on file — the "Flock ended" banner and restart.
  const meter = conversationMeter({
    plan: 'fledgling',
    conversationsUsed: row.conversationsUsed,
    now,
  });
  return {
    kind: 'owner',
    banner: limitBanner(meter) ?? flockEndedBanner(input, now),
    planCard: fledglingCard(derived, input.members.length),
    invoices: input.invoices.length
      ? { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() }
      : { empty: 'No invoices. Fledgling is free.' },
    side,
  };
}

// The public face the page and dialogs import (kept on billing-view so
// the split stays invisible to its callers):
export type {
  BillingView,
  BillingViewInput,
  BillingAction,
  BillingInvoiceView,
  BillingFailureKind,
} from './copy';
export { AIRFORCE_MAILTO } from './copy';
export { formatBillingDay } from './format';
export { billingFailureBanner } from './banners';
