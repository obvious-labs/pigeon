/**
 * Seat metering (W-68, W-72): Fledgling refuses a third seat before any
 * email goes out; Flock quotes the +$29.00 and the new total before the
 * invite sends, and an invitation nobody accepts costs nothing. Pure
 * logic; the service layer calls it before the email adapter.
 */
import { seatIncreaseQuote } from './plans';
import type { PlanId } from '@/integrations/billing/types';

export type InviteSeatCheck =
  | { ok: true; quote: null }
  | { ok: true; quote: { increase: string; newTotal: string } }
  | { ok: false; code: 'over_fledgling_seats' | 'over_flock_seats' };

/** The words W-68 names exactly. */
export const FLEDGLING_SEAT_REFUSAL = 'Fledgling includes 2 seats. Try Flock to invite more.';
/** The words W-71 names for the locked-out teammate. */
export const OVER_FLEDGLING_SEATS = 'Your team is over Fledgling\u2019s 2 seats';

/**
 * The seat check an invite runs BEFORE any email is sent (W-68, W-72).
 * `pendingInvites` counts unaccepted invitations — they hold no seat and
 * cost nothing until the person joins.
 */
export function checkInviteSeats(input: {
  plan: PlanId;
  membersInUse: number;
  pendingInvites: number;
}): InviteSeatCheck {
  const { plan, membersInUse } = input;
  if (plan === 'fledgling') {
    if (membersInUse >= 2) return { ok: false, code: 'over_fledgling_seats' };
    return { ok: true, quote: null };
  }
  if (plan === 'flock' || plan === 'flock_trial' || plan === 'airforce') {
    // On Flock the seat count grows when the person joins, not when the
    // invite sends; the quote is what Billing will say (W-72).
    return { ok: true, quote: seatIncreaseQuote(membersInUse) };
  }
  return { ok: false, code: 'over_flock_seats' };
}
