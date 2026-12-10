import type { FaultKind } from '@/integrations/faults';

/**
 * The checker-facing shared AI-model fault (decision 0010's "Model down
 * (W-33, W-37)" mechanism row): a process-wide fault the Ami double
 * consults on every gated call, armed through the dev-only fault route
 * with `target: "ami"`. The emulated model is constructed per request
 * (core/ami/connectors.ts), so the per-instance switches on a double
 * cannot carry a fault across requests — the same bundle-split reason
 * the connector and email faults keep their state on `globalThis`.
 * Armed, every sort, lookup and draft rejects with the double's own
 * failure mode (decision 0005: the model is down), so a checker can
 * walk W-33's unsorted inbox and W-37's model-down refusal in the UI.
 *
 * The gate is the route's `sharedFaultDecision` refusal: the sandbox arms
 * it with ALLOW_FAULT_SWITCHES and a preview only with
 * ALLOW_PREVIEW_FAULT_SWITCHES; production never exists, so there is no
 * secret to leak — the 404 is the whole defense.
 */

/** The armed AI fault, or undefined when model calls pass through. */
interface ArmedFault {
  kind: FaultKind;
  message?: string;
}

/** Where the process-wide state lives, shared by every bundle copy. */
const STORE_KEY = '__pigeon_amiFault';

function globalStore(): { armed?: ArmedFault } {
  const host = globalThis as typeof globalThis & { [STORE_KEY]?: { armed?: ArmedFault } };
  host[STORE_KEY] ??= {};
  return host[STORE_KEY];
}

/** Arm the AI fault: every gated model call fails with it until reset. */
export function armAmiFault(kind: FaultKind, message?: string): void {
  globalStore().armed = { kind, message };
}

/** Back to a healthy model. */
export function resetAmiFault(): void {
  globalStore().armed = undefined;
}

/** The armed fault as a plain record for the route's response, or undefined. */
export function amiFaultState(): ArmedFault | undefined {
  return globalStore().armed;
}

/** What the Ami double consults before a scripted call. */
export function takeAmiFault(): ArmedFault | undefined {
  return globalStore().armed;
}
