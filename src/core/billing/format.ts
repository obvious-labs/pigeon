/**
 * The billing page's pure words-for-values formatting (T9): the shared day
 * format, the card words and the payment-day derivations. Split out of
 * billing-view.ts per the audit's oversized-modules table; every export
 * keeps its signature.
 */
import type { SubscriptionRow } from '@/data-access/billing';
import type { SubscriptionSnapshot } from '@/core/billing/state-machine';

/** "November 18" — the day as every billing screen shows it (UTC). */
export function formatDay(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** The stored brand ("visa", from the seed; "Visa", from the double) drawn the prototype's way. */
export function cardBrandWords(brand: string): string {
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

/** "Visa ending 4242" — or just "Link" for a wallet method, which carries no digits to end in. */
export function cardWords(card: { brand: string; last4: string }): string {
  // '····' is the masked last four the Stripe adapter stores for wallet
  // payment methods (Link) that have no digits of their own.
  return card.last4 === '····'
    ? cardBrandWords(card.brand)
    : `${cardBrandWords(card.brand)} ending ${card.last4}`;
}

/** Flock's next payment day: the period already paid for, else 30 days out — the cycle the adapter charges on. */
export function nextPaymentDate(row: SubscriptionRow, now: Date): Date {
  if (row.currentPeriodEnd) return row.currentPeriodEnd;
  const in30 = new Date(now);
  in30.setUTCDate(in30.getUTCDate() + 30);
  return in30;
}

export function trialDaysLeftOf(snap: SubscriptionSnapshot, now: Date): number | null {
  if (snap.plan !== 'flock_trial' || snap.trialEndsAt === null) return null;
  const msLeft = snap.trialEndsAt.getTime() - now.getTime();
  return Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
}

/** "November 18" — the day format the page's dialogs and banners share. */
export function formatBillingDay(date: Date): string {
  return formatDay(date);
}
