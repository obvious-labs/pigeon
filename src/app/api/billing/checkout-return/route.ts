/**
 * GET /api/billing/checkout-return — Stripe sends the owner back here
 * from the hosted checkout (W-70). The return's reconciliation is a
 * write, so it happens in this route handler and never in the /billing
 * page's render: a render that wrote would run side effects in a GET
 * (the audit's billing finding). Whoever lands first — the webhook or
 * this return — applies the same idempotent writes; the page only ever
 * draws the row's true state.
 */
import { NextResponse } from 'next/server';

import { requireAuthSession } from '@/auth/session';
import { defaultBillingConnector } from '@/core/billing/connector';
import { completeCheckoutFromReturn } from '@/core/billing/service';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { findMemberByEmail, getOrganization } from '@/data-access/team';
import { organizationIdForMemberUser } from '@/data-access/feedback';

export async function GET(request: Request): Promise<Response> {
  const session = await requireAuthSession();
  const db = await getDb();
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session_id');
  const organizationId = await organizationIdForMemberUser(db, session.user.id);
  const self = organizationId
    ? await findMemberByEmail(db, organizationId, session.user.email)
    : null;
  const workspace = organizationId ? await getOrganization(db, organizationId) : null;
  // Only the owner's return reconciles (W-76); a return with no session
  // to finish is a cancelled checkout. Either way the page draws the
  // row's true state, and the webhook applies the checkout when it lands.
  if (!organizationId || !workspace || !self || self.role !== 'owner' || !sessionId) {
    return NextResponse.redirect(new URL('/billing', url.origin));
  }
  let event: 'card_added' | 'card_changed' | 'payment_fixed' | null = null;
  try {
    const { billing } = await defaultBillingConnector();
    // The owner context lets the completed checkout fire its emails
    // (W-73 receipt, W-74 failure) on the same idempotent gates the
    // webhook applies — whoever lands first, never twice.
    event = await completeCheckoutFromReturn(db, billing, organizationId, sessionId, {
      context: {
        ownerEmail: self.email,
        ownerName: self.name,
        workspaceName: workspace.name,
        returnUrl: `${getEnv().appUrl}/billing`,
      },
    });
  } catch (error) {
    // A failure here changes nothing — the page draws the row's true
    // state and the webhook retries the delivery.
    console.error('[billing] checkout return could not be reconciled:', error);
  }
  return NextResponse.redirect(new URL(event ? `/billing?event=${event}` : '/billing', url.origin));
}
