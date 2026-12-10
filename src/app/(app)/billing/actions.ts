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
import { z } from 'zod';

import { getEnv } from '@/env';
import {
  cancelFlock,
  resumeFlock,
  startCheckoutForOwner,
  startTrial,
  type StartCheckoutOutcome,
} from '@/core/billing/service';
import { defaultBillingConnector } from '@/core/billing/connector';
import { getOrganization } from '@/core/workspace';
import { requireRole, requireWorkspaceContext, RoleRefusedError } from '@/auth/workspace';
import { requireAuthSession } from '@/auth/session';

/** Where a failed billing mutation sends the owner: a plain-language banner, never a silent 500 (W-70, W-75). */
const ERROR_TARGETS = {
  checkout: '/billing?error=checkout_failed',
  cancel: '/billing?error=cancel_failed',
  resume: '/billing?error=resume_failed',
} as const;

/**
 * The card the emulated in-process checkout "comes back" with (W-70):
 * Pigeon stores only brand and last four, and the double's hosted page has
 * no real card to return — a stand-in test card (Visa ending 4242) takes
 * its place.
 * Passed to the core orchestration, which uses it only on the emulated
 * paths; a hosted checkout never sees it.
 */
const EMULATED_CHECKOUT_CARD = {
  stripePaymentMethodId: 'pm_double_visa',
  brand: 'Visa',
  last4: '4242',
} as const;

async function requireOwnerBilling() {
  const context = await requireWorkspaceContext();
  // The one role gate (W-76), the shared helper — billing keeps no owner
  // check of its own (OD10-01): the local member.role comparison is gone.
  // The edge decides where a refusal sends the person: back to /billing,
  // which draws the non-owner's view.
  try {
    await requireRole(context, 'owner');
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    redirect('/billing');
  }
  const { db, organizationId } = context;
  // The billing emails name the owner — the session's name and address,
  // the two fields the workspace context deliberately does not carry.
  const { user } = await requireAuthSession();
  const workspace = await getOrganization(db, organizationId);
  if (!workspace) redirect('/billing');
  return {
    db,
    organizationId,
    workspaceName: workspace!.name,
    owner: { email: user.email, name: user.name },
  };
}

/** "Try Flock free for 14 days" (W-69). */
/**
 * ActionResult exemption (OD10-10, written down): every billing outcome is
 * a whole-page redirect — the page re-derives its state from the row — so
 * there is no envelope for a client to draw.
 */
export async function startTrialAction(): Promise<void> {
  const { db, organizationId } = await requireOwnerBilling();
  await startTrial(db, organizationId);
  revalidatePath('/billing');
}

/** Where a checkout outcome sends the owner: the hosted page, or the one-shot banner event. */
function targetOf(outcome: StartCheckoutOutcome): string {
  return outcome.kind === 'hosted'
    ? outcome.url
    : outcome.event
      ? `/billing?event=${outcome.event}`
      : '/billing';
}

/**
 * "Add a card" / "Change card" / "Start Flock again" (W-70, W-73, W-74,
 * W-75): a thin edge — the owner's context in, one core call, the
 * redirect out. The orchestration (which writes happen for each variant
 * on each connector mode) lives in `startCheckoutForOwner`; the action
 * only maps the outcome to where the owner lands. A provider failure
 * redirects to a plain-language error banner — never a silent 500.
 *
 * ActionResult exemption (OD10-10, the audit's own "write down the
 * exemptions"): every outcome is a whole-page redirect — the hosted
 * checkout, the error banner — so there is no envelope for a client to
 * draw. The variant still parses with Zod: an unknown one is refused
 * before any core call.
 */
export async function startCheckoutAction(variant: string): Promise<void> {
  const parsed = z.enum(['trial', 'change', 'restart']).safeParse(variant);
  if (!parsed.success) {
    redirect(ERROR_TARGETS.checkout);
  }
  const { db, organizationId, workspaceName, owner } = await requireOwnerBilling();
  const env = getEnv();
  let target: string;
  try {
    const resolved = await defaultBillingConnector();
    const outcome = await startCheckoutForOwner(
      db,
      resolved,
      organizationId,
      parsed.data,
      {
        ownerEmail: owner.email,
        ownerName: owner.name,
        workspaceName,
        // The emails' "update card" link stays on the page; the hosted
        // checkout itself returns through the route handler that
        // reconciles the session (never the page's render).
        returnUrl: `${env.appUrl}/billing`,
        checkoutReturnUrl: `${env.appUrl}/api/billing/checkout-return`,
      },
      EMULATED_CHECKOUT_CARD,
    );
    target = targetOf(outcome);
    if (outcome.kind === 'returned') revalidatePath('/billing');
  } catch (error) {
    console.error('[billing] checkout could not start:', error);
    target = ERROR_TARGETS.checkout;
  }
  redirect(target);
}

/** "Cancel Flock" (W-75): Flock runs to the day already paid for. */
/**
 * ActionResult exemption (OD10-10, written down): a failure redirects to
 * the error banner, a success re-renders the page — no envelope to draw.
 */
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
/**
 * ActionResult exemption (OD10-10, written down): a failure redirects to
 * the error banner, a success re-renders the page — no envelope to draw.
 */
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
