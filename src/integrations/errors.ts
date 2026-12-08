/**
 * Structural adapter errors: modes that have no real implementation yet, and
 * credentials handed to an adapter in the wrong mode.
 */

export class AdapterNotImplementedError extends Error {
  constructor(provider: string, mode: 'development' | 'production') {
    super(
      `No real ${provider} adapter for ${mode} mode yet. Emulated is the default adapter mode ` +
        '(decision 0008); the real adapter arrives with its connection package.',
    );
    this.name = 'AdapterNotImplementedError';
  }
}

export class CredentialModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CredentialModeError';
  }
}
