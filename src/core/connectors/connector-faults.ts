import type { FaultKind } from '@/integrations/faults';

/**
 * The checker-facing shared connector fault (decision 0010's W-59
 * mechanism row): a process-wide fault the connector connect flows
 * consult before touching an adapter, armed through the dev-only fault
 * route. It lives in core — the connect flow reads it in-process — so the
 * emulated adapters' folder (src/emulated) ships only doubles and core
 * imports no emulated adapter directly. Armed, the next connector flow's
 * adapter call fails with the
 * fault, the flow marks the connector `needs_attention`, and the card
 * shows the state with its prototype words — the path a checker walks
 * to prove W-59. The recipe lives in docs/getting-started.md
 * ("Useful extras").
 *
 * The gate is the route's `sharedFaultDecision` refusal: the sandbox arms
 * it with ALLOW_FAULT_SWITCHES and a preview only with
 * ALLOW_PREVIEW_FAULT_SWITCHES; production never exists, so there is no
 * secret to leak — the 404 is the whole defense.
 */

/**
 * The armed fault is stored on `globalThis`, not in module scope. Next.js
 * bundles each server entry separately, so this module exists once per
 * bundle (the route handler's copy, the connectors page's copy, the email
 * send path's copy — seen in the build output as distinct chunks). A
 * module-level `let armed` would therefore be a different state per bundle:
 * a fault armed through the route never reached the connect flows (the T7
 * finding). `globalThis` is process-wide, so every copy reads the same
 * state.
 */

/** The armed connector fault, or undefined when connects pass through. */
interface ArmedFault {
  target?: string;
  kind: FaultKind;
  message?: string;
}

/** Where the process-wide state lives, shared by every bundle copy. */
const STORE_KEY = '__pigeon_connectorFault';

function globalStore(): { armed?: ArmedFault } {
  const host = globalThis as typeof globalThis & { [STORE_KEY]?: { armed?: ArmedFault } };
  host[STORE_KEY] ??= {};
  return host[STORE_KEY];
}

/** The armed connector fault, or undefined when connects pass through. */
function readArmed(): ArmedFault | undefined {
  return globalStore().armed;
}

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
  globalStore().armed = { target, kind, message };
}

/** Back to healthy connects. */
export function resetConnectorFault(): void {
  globalStore().armed = undefined;
}

/** The armed fault as a plain record for the route's response, or undefined. */
export function connectorFaultState(): ArmedFault | undefined {
  return readArmed();
}

/**
 * What a connector flow consults before an adapter call: the armed
 * fault when it targets this kind (or any), else undefined.
 */
export function takeConnectorFault(
  target: string,
): { kind: FaultKind; message: string } | undefined {
  const fault = readArmed();
  if (!fault) return undefined;
  if (fault.target && fault.target !== target) return undefined;
  return {
    kind: fault.kind,
    message: fault.message ?? 'The provider could not be reached just now. Try connecting again.',
  };
}
