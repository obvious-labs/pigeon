'use server';

/**
 * The Billing page's server actions (T9): thin edges that call the merged
 * billing domain (PR #18) and let the page re-derive its state from the row.
 * Only the workspace's owner manages billing (W-76); every action refuses a
 * non-owner, and a refused domain transition simply draws the true state.
 *
 * On the emulated double the checkout completes in-process (the double has
 * no hosted page to return from); a connected Stripe adapter sends the
 * owner to the hosted page and the webhook completes the session.
 */
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import { getEnv } from '@/env';
import { getDb } from '@/db';
import {
  cancelFlock,
  completeCardCheckout,
  resumeFlock,
  startCheckout,
  startTrial,
  type CheckoutContext,
} from '@/core/billing/service';
import { defaultBillingConnector } from '@/core/billing/connector';
import { getOrganization, findMemberByEmail } from '@/data-access/team';
import { organizationIdForMemberUser } from '@/data-access/feedback';

type CardEvent = 'card_added' | 'card_changed';

function eventFor(variant: 'trial' | 'change' | 'restart'): CardEvent {
  return variant === 'change' ? 'card_changed' : 'card_added';
}

async function requireOwnerBilling() {
  const session = await requireAuthSession();
  const db = await getDb();
  const organizationId = await organizationIdForMemberUser(db, session.user.id);
  if (!organizationId) redirect('/billing');
  const workspace = await getOrganization(db, organizationId);
  const self = await findMemberByEmail(db, organizationId, session.user.email);
  if (!workspace || !self || self.role !== 'owner') redirect('/billing');
  return { db, organizationId, workspaceName: workspace.name, owner: self };
}

/** "Try Flock free for 14 days" (W-69). */
export async function startTrialAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  await startTrial(db, organizationId);
  revalidatePath('/billing');
}

/**
 * "Add a card" / "Change card" / "Start Flock again" (W-70, W-75): opens
 * the hosted checkout, which on the emulated double completes in-process
 * and returns to /billing with a one-shot banner.
 */
export async function startCheckoutAction(
  variant: 'trial' | 'change' | 'restart',
): Promise<void> {
  const { db, organizationId, workspaceName, owner } = await requireOwnerBilling();
  const env = getEnv();
  const context: CheckoutContext = {
    ownerEmail: owner.email,
    ownerName: owner.name,
    workspaceName,
    returnUrl: `${env.appUrl}/billing`,
  };
  const { billing, mode } = await defaultBillingConnector(db, organizationId);
  const checkout = await startCheckout(db, billing, organizationId, context);
  if (mode === 'emulated') {
    await completeCardCheckout(db, {
      organizationId,
      sessionId: checkout.sessionId,
      event: eventFor(variant),
    });
    revalidatePath('/billing');
    redirect(`/billing?event=${eventFor(variant)}`);
  }
  redirect(checkout.url);
}

/** "Cancel Flock" (W-75): Flock runs to the day already paid for. */
export async function cancelFlockAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  await cancelFlock(db, organizationId);
  revalidatePath('/billing');
}

/** "Keep Flock" (W-75): lift the cancellation before the period ends. */
export async function resumeFlockAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  await resumeFlock(db, organizationId);
  revalidatePath('/billing');
}
