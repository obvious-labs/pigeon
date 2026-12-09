import type { FaultKind } from '@/integrations/faults';
import type { Env } from '@/env';

/**
 * The checker-facing shared fault (decision 0010's F4 doubles, K-11's
 * forceable failure): a process-wide fault the email double consults on
 * every send, armed through the dev-only fault route. Unlike the per-
 * instance switches on a double, this survives across requests, so a
 * checker can arm a delivery failure and then walk the UI's partial
 * accounting and retry affordance.
 *
 * The gate lives in `sharedFaultDecision`, exported so its refusal is
 * unit-provable. It never exists on a deployed environment, so there is
 * no secret to leak — the 404 is the whole defense.
 */

/** The armed shared fault, or undefined when sends pass through. */
let armed: { kind: FaultKind; message?: string } | undefined;

/** 'allow' only off every deployed environment and only with the flag set. */
export function sharedFaultDecision(
  env: Pick<Env, 'appEnv' | 'allowFaultSwitches'>,
): 'allow' | 'refuse' {
  return env.appEnv === 'sandbox' && env.allowFaultSwitches ? 'allow' : 'refuse';
}

/** Arm the shared fault: every gated send fails with it until reset. */
export function armSharedFault(kind: FaultKind, message?: string): void {
  armed = { kind, message };
}

/** Back to healthy sends. */
export function resetSharedFault(): void {
  armed = undefined;
}

/** The armed fault as a plain record for the route's response, or undefined. */
export function sharedFaultState(): { kind: FaultKind; message?: string } | undefined {
  return armed;
}

/** What the email double consults before a scripted send. */
export function takeSharedFault(): { kind: FaultKind; message?: string } | undefined {
  return armed;
}

/**
 * The shared billing decline (decision 0010's fault switch for W-74): arm
 * it and the billing double's next payment attempt — a checkout's first
 * payment or a retry — declines once. Like the shared email fault, it is
 * process-wide so a checker can arm it through the dev fault route and
 * then walk the declined state in the UI; it is consumed by the attempt,
 * so the retry after a card update goes through.
 */

let billingDeclineArmed = false;

/** Arm the decline: the billing double's next payment attempt fails. */
export function armBillingDecline(): void {
  billingDeclineArmed = true;
}

/** Clear the decline (the fault route's reset clears both faults). */
export function resetBillingDecline(): void {
  billingDeclineArmed = false;
}

/** Whether a decline is armed (the fault route's GET reports it). */
export function billingDeclineArmedState(): boolean {
  return billingDeclineArmed;
}

/** What the billing double consults before a payment attempt: consume once. */
export function takeBillingDecline(): boolean {
  const armed_ = billingDeclineArmed;
  billingDeclineArmed = false;
  return armed_;
}
