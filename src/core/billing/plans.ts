/**
 * The plans (decision 0006, W-64) and the money rule (W-77): amounts are
 * integer cents, formatted for the screens, and every displayed amount is
 * computed from the same seat price Stripe charges. Pure functions only.
 */
import type { Plan, PlanId } from '@/integrations/billing/types';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';

/** Core-facing re-export: app code names plans without importing integrations. */
export type { Plan, PlanId };

/** @public — rendered by the billing screens (later package). */
export const FLEDGLING: Plan = {
  id: 'fledgling',
  name: 'Fledgling',
  seatLimit: 2,
  conversationLimit: 100,
  priceCents: 0,
};

/** Flock's plan row; its seat count and price grow with the seats (W-72). */
export const FLOCK: Plan = {
  id: 'flock',
  name: 'Flock',
  seatLimit: Number.POSITIVE_INFINITY,
  conversationLimit: null,
  priceCents: FLOCK_SEAT_PRICE_CENTS,
};

/** @public — rendered by the billing screens (later package). */
export const AIRFORCE: Plan = {
  id: 'airforce',
  name: 'Airforce',
  seatLimit: Number.POSITIVE_INFINITY,
  conversationLimit: null,
  priceCents: 0,
};

/** The trial is Flock's limits under the name the screens show (W-69). */
/** @public — rendered by the billing screens (later package). */
export const FLOCK_TRIAL: Plan = {
  id: 'flock_trial',
  name: 'Flock trial',
  seatLimit: Number.POSITIVE_INFINITY,
  conversationLimit: null,
  priceCents: 0,
};

export const PLANS: Record<PlanId, Plan> = {
  fledgling: FLEDGLING,
  flock_trial: FLOCK_TRIAL,
  flock: FLOCK,
  airforce: AIRFORCE,
};

/** The Airforce contact, here and on the home page (W-64). */
export const AIRFORCE_EMAIL = 'hello@trypigeon.app';

/** "$145.00" — cents to the screen, never the reverse (W-77). */
export function formatUsd(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error(`Amounts are non-negative integer cents, got ${cents}`);
  }
  return `$${(cents / 100).toFixed(2)}`;
}

/** Flock's monthly total for a seat count: seats × $29.00, in cents (W-72). */
export function flockTotalCents(seats: number): number {
  if (!Number.isInteger(seats) || seats < 1) {
    throw new Error(`Seats are a positive integer, got ${seats}`);
  }
  return seats * FLOCK_SEAT_PRICE_CENTS;
}

/** The +$29.00 an extra seat adds, and the new total (W-72). */
export function seatIncreaseQuote(currentSeats: number): { increase: string; newTotal: string } {
  const newTotal = flockTotalCents(currentSeats + 1);
  return {
    increase: formatUsd(FLOCK_SEAT_PRICE_CENTS),
    newTotal: formatUsd(newTotal),
  };
}
