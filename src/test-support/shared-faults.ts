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
interface ArmedFault {
  kind: FaultKind;
  message?: string;
}

/**
 * The armed fault is stored on `globalThis`, not in module scope: Next.js
 * bundles each server entry separately, so the route handler's copy of this
 * module and the email send path's copy would otherwise hold two different
 * `armed` states — the same bundle split that broke the connector fault
 * (see connector-faults.ts).
 */
const STORE_KEY = '__pigeon_sharedFault';

function globalStore(): { armed?: ArmedFault } {
  const host = globalThis as typeof globalThis & { [STORE_KEY]?: { armed?: ArmedFault } };
  host[STORE_KEY] ??= {};
  return host[STORE_KEY];
}

/** 'allow' only off every deployed environment and only with the flag set. */
export function sharedFaultDecision(
  env: Pick<Env, 'appEnv' | 'allowFaultSwitches'>,
): 'allow' | 'refuse' {
  return env.appEnv === 'sandbox' && env.allowFaultSwitches ? 'allow' : 'refuse';
}

/** Arm the shared fault: every gated send fails with it until reset. */
export function armSharedFault(kind: FaultKind, message?: string): void {
  globalStore().armed = { kind, message };
}

/** Back to healthy sends. */
export function resetSharedFault(): void {
  globalStore().armed = undefined;
}

/** The armed fault as a plain record for the route's response, or undefined. */
export function sharedFaultState(): ArmedFault | undefined {
  return globalStore().armed;
}

/** What the email double consults before a scripted send. */
export function takeSharedFault(): ArmedFault | undefined {
  return globalStore().armed;
}
