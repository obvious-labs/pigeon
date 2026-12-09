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
  applyCompletedCheckout,
  cancelFlock,
  changeCard,
  completeCardCheckout,
  resumeFlock,
  retryPaymentAfterCardUpdate,
  startCheckout,
  startTrial,
  type CheckoutContext,
  type CheckoutNotify,
} from '@/core/billing/service';
import { defaultBillingConnector } from '@/core/billing/connector';
import { getOrganization, findMemberByEmail } from '@/data-access/team';
import { getSubscription, updateSubscription } from '@/data-access/billing';
import { organizationIdForMemberUser } from '@/data-access/feedback';

/** Where a failed billing mutation sends the owner: a plain-language banner, never a silent 500 (W-70, W-75). */
const ERROR_TARGETS = {
  checkout: '/billing?error=checkout_failed',
  cancel: '/billing?error=cancel_failed',
  resume: '/billing?error=resume_failed',
} as const;

/**
 * The card the emulated in-process checkout "comes back" with (W-70):
 * Pigeon stores only brand and last four, and the double's hosted page has
 * no real card to return — the BUILD-NOTES test card stands in for one.
 */
const EMULATED_CHECKOUT_CARD = {
  stripePaymentMethodId: 'pm_double_visa',
  brand: 'Visa',
  last4: '4242',
} as const;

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
 * "Add a card" / "Change card" / "Start Flock again" (W-70, W-73, W-74,
 * W-75): opens the hosted checkout, which on the emulated double completes
 * in-process and returns to /billing with a one-shot banner; a connected
 * Stripe adapter sends the owner to the hosted page and the webhook
 * completes the session. Each emulated variant now walks the behavior its
 * criterion names: a card change charges nothing (W-80); a trial's card
 * waits for the trial's end (W-70); a Flock purchase or "Start Flock
 * again" pays at once — invoice row and receipt email (W-73); "Update
 * card" on a past-due workspace retries at once, with 'Payment went
 * through' when it lands (W-74). A provider failure redirects to a
 * plain-language error banner — never a silent 500.
 */
export async function startCheckoutAction(variant: 'trial' | 'change' | 'restart'): Promise<void> {
  const { db, organizationId, workspaceName, owner } = await requireOwnerBilling();
  const env = getEnv();
  let target: string;
  try {
    const context: CheckoutContext = {
      ownerEmail: owner.email,
      ownerName: owner.name,
      workspaceName,
      returnUrl: `${env.appUrl}/billing`,
    };
    const notify: CheckoutNotify = { context };
    const { billing, mode } = await defaultBillingConnector();
    const row = await getSubscription(db, organizationId);
    if (mode === 'emulated') {
      if (
        variant === 'change' ||
        (variant === 'restart' && row?.plan === 'flock' && row.paymentRetryUntil)
      ) {
        // A card change (W-80), or "Update card" on a past-due workspace
        // (W-74): no new subscription — the card is stored, and the
        // open invoice is retried at once.
        await changeCard(db, billing, organizationId, EMULATED_CHECKOUT_CARD.stripePaymentMethodId);
        if (variant === 'restart') {
          const result = await retryPaymentAfterCardUpdate(db, billing, organizationId, notify);
          target = result.paid ? '/billing?event=payment_fixed' : '/billing';
        } else {
          target = '/billing?event=card_changed';
        }
      } else if (variant === 'trial') {
        // W-70: the card is stored, the trial moves to Flock, and the
        // first payment waits for the trial's end — no invoice yet.
        await completeCardCheckout(db, billing, organizationId, EMULATED_CHECKOUT_CARD);
        const current = await getSubscription(db, organizationId);
        await updateSubscription(db, organizationId, {
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          seatCount: Math.max(1, current?.seatCount ?? 0),
        });
        target = '/billing?event=card_added';
      } else {
        // W-73: a full payment checkout — Fledgling to Flock, or "Start
        // Flock again" (W-75). The double's hosted page completes the
        // payment; the same domain path the webhook uses applies the
        // subscription, the invoice row and the receipt email.
        const checkout = await startCheckout(db, billing, organizationId, context);
        const completed = await billing.retrieveCheckoutSession(checkout.sessionId);
        if (completed) await applyCompletedCheckout(db, completed, notify);
        // The row's true state draws: paid Flock, or past-due with the
        // failure email sent when the forced decline was armed (W-74).
        target = '/billing';
      }
      revalidatePath('/billing');
    } else {
      // The hosted page completes the flow: the webhook applies the session
      // when Stripe calls, and the /billing return path applies the same
      // idempotent writes when the person lands back first (W-70).
      const checkout = await startCheckout(db, billing, organizationId, context);
      target = checkout.url;
    }
  } catch (error) {
    console.error('[billing] checkout could not start:', error);
    target = ERROR_TARGETS.checkout;
  }
  redirect(target);
}

/** "Cancel Flock" (W-75): Flock runs to the day already paid for. */
export async function cancelFlockAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  try {
    const { billing } = await defaultBillingConnector();
    await cancelFlock(db, billing, organizationId);
  } catch (error) {
    console.error('[billing] cancellation could not start:', error);
    redirect(ERROR_TARGETS.cancel);
  }
  revalidatePath('/billing');
}

/** "Keep Flock" (W-75): lift the cancellation before the period ends. */
export async function resumeFlockAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  try {
    const { billing } = await defaultBillingConnector();
    await resumeFlock(db, billing, organizationId);
  } catch (error) {
    console.error('[billing] Flock could not resume:', error);
    redirect(ERROR_TARGETS.resume);
  }
  revalidatePath('/billing');
}
