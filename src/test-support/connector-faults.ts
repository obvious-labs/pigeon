import type { FaultKind } from '@/integrations/faults';

/**
 * The checker-facing shared connector fault (decision 0010's W-59
 * mechanism row): a process-wide fault the connector connect flows
 * consult before touching an adapter, armed through the dev-only fault
 * route. Armed, the next connector flow's adapter call fails with the
 * fault, the flow marks the connector `needs_attention`, and the card
 * shows the state with its prototype words — the path a checker walks
 * to prove W-59. The checker recipe lives in docs/BUILD-NOTES.md.
 *
 * The gate is the route's `sharedFaultDecision` refusal: it never
 * exists on a deployed environment, so there is no secret to leak —
 * the 404 is the whole defense.
 */

/** The armed connector fault, or undefined when connects pass through. */
let armed: { target?: string; kind: FaultKind; message?: string } | undefined;

/**
 * Arm the connector fault. `target` scopes it to one connector kind
 * (a card's kind, e.g. 'stripe'); omitted, it fails every connector
 * flow until reset.
 */
export function armConnectorFault(
  target: string | undefined,
  kind: FaultKind,
  message?: string,
): void {
  armed = { target, kind, message };
}

/** Back to healthy connects. */
export function resetConnectorFault(): void {
  armed = undefined;
}

/** The armed fault as a plain record for the route's response, or undefined. */
export function connectorFaultState():
  { target?: string; kind: FaultKind; message?: string } | undefined {
  return armed;
}

/**
 * What a connector flow consults before an adapter call: the armed
 * fault when it targets this kind (or any), else undefined.
 */
export function takeConnectorFault(
  target: string,
): { kind: FaultKind; message: string } | undefined {
  const fault = armed;
  if (!fault) return undefined;
  if (fault.target && fault.target !== target) return undefined;
  return {
    kind: fault.kind,
    message: fault.message ?? 'The provider could not be reached just now. Try connecting again.',
  };
}
