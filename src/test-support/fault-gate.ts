import { AdapterFaultError, type FaultKind, type ProviderFault } from '@/integrations/faults';

/**
 * The fault switch shared by every double: arm a failure, a delay, or a
 * revocation, and every gated call on that double behaves accordingly until
 * reset. This is the checker-facing mechanism from decision 0010.
 */

const DEFAULT_MESSAGES: Record<FaultKind, (provider: string) => string> = {
  down: (provider) => `${provider} is not responding right now.`,
  refused: (provider) => `${provider} refused the request.`,
  declined: (provider) => `${provider} was not connected. Nothing was read.`,
  revoked: (provider) => `${provider} access is no longer valid. Reconnect it.`,
};

export interface FaultSwitches {
  /** Arm a fault: every gated call fails with it until reset. */
  failWith(kind: FaultKind, message?: string): void;
  /** Delay every gated call by `ms` — a slow provider. */
  respondAfter(ms: number): void;
  /** The provider stopped accepting Pigeon (W-59: shows "Needs attention"). */
  revoke(): void;
  /** Back to the scripted, healthy behavior. */
  reset(): void;
}

export interface FaultGate {
  /** Every double method calls this before doing its scripted work. */
  gate(): Promise<void>;
  readonly switches: FaultSwitches;
}

export function createFaultGate(provider: string): FaultGate {
  let fault: ProviderFault | undefined;
  let latencyMs = 0;

  const switches: FaultSwitches = {
    failWith(kind, message) {
      fault = { kind, message: message ?? DEFAULT_MESSAGES[kind](provider) };
    },
    respondAfter(ms) {
      latencyMs = ms;
    },
    revoke() {
      switches.failWith('revoked');
    },
    reset() {
      fault = undefined;
      latencyMs = 0;
    },
  };

  return {
    switches,
    async gate() {
      if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
      if (fault) throw new AdapterFaultError(fault);
    },
  };
}
