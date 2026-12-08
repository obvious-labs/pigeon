/**
 * Scripted failure modes shared by the model double and the connector doubles
 * (decisions 0005 and 0010). A fault is what a checker arms to walk a failure
 * path: the model being down, a provider refusing a send, a revoked connection.
 */

export type FaultKind = 'down' | 'refused' | 'declined' | 'revoked';

export interface ProviderFault {
  kind: FaultKind;
  /** Developer-facing detail; core maps the kind to the criteria's UI copy. */
  message: string;
}

/** Thrown by an emulated adapter while its fault switch is armed. */
export class AdapterFaultError extends Error {
  readonly fault: ProviderFault;

  constructor(fault: ProviderFault) {
    super(fault.message);
    this.name = 'AdapterFaultError';
    this.fault = fault;
  }
}
