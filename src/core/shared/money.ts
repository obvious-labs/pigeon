/**
 * Layer-neutral money formatting (W-77): amounts are integer cents and are
 * formatted for the screen, never the reverse. Pure functions only.
 */

/** "$145.00" — cents to the screen, never the reverse (W-77). */
export function formatUsd(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error(`Amounts are non-negative integer cents, got ${cents}`);
  }
  return `$${(cents / 100).toFixed(2)}`;
}
