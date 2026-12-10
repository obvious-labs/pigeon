import { describe, expect, it } from 'vitest';

import { findEnvVarDrift } from './doctor';
import { expectedSettings } from './expected-settings';

describe('findEnvVarDrift', () => {
  it('aggregates targets across separate Vercel env entries with the same key', () => {
    const drift = findEnvVarDrift(
      [{ name: 'CREDENTIAL_ENCRYPTION_KEYS', targets: ['production', 'preview'], sensitive: true }],
      [
        { key: 'CREDENTIAL_ENCRYPTION_KEYS', target: ['production'], type: 'sensitive' },
        { key: 'CREDENTIAL_ENCRYPTION_KEYS', target: ['preview'], type: 'sensitive' },
      ],
    );

    expect(drift).toEqual([]);
  });

  it('reports a missing target even when another target entry exists', () => {
    const drift = findEnvVarDrift(
      [{ name: 'CREDENTIAL_ENCRYPTION_KEYS', targets: ['production', 'preview'], sensitive: true }],
      [{ key: 'CREDENTIAL_ENCRYPTION_KEYS', target: ['production'], type: 'sensitive' }],
    );

    expect(drift).toEqual([
      'Environment variable CREDENTIAL_ENCRYPTION_KEYS is not enabled for preview',
    ]);
  });

  it('reports when a required sensitive env var is not marked sensitive', () => {
    const drift = findEnvVarDrift(
      [{ name: 'CREDENTIAL_ENCRYPTION_KEYS', targets: ['production', 'preview'], sensitive: true }],
      [
        { key: 'CREDENTIAL_ENCRYPTION_KEYS', target: ['production'], type: 'sensitive' },
        { key: 'CREDENTIAL_ENCRYPTION_KEYS', target: ['preview'], type: 'encrypted' },
      ],
    );

    expect(drift).toEqual([
      'Environment variable CREDENTIAL_ENCRYPTION_KEYS is not marked sensitive for preview',
    ]);
  });

  it('reports completely missing env vars', () => {
    const drift = findEnvVarDrift(
      [{ name: 'CREDENTIAL_ENCRYPTION_KEYS', targets: ['production', 'preview'] }],
      [],
    );

    expect(drift).toEqual([
      'Environment variable CREDENTIAL_ENCRYPTION_KEYS is missing from the live project',
    ]);
  });

  it('includes CREDENTIAL_ENCRYPTION_KEYS as sensitive for production and preview in expectedSettings', () => {
    expect(expectedSettings.envVars).toContainEqual({
      name: 'CREDENTIAL_ENCRYPTION_KEYS',
      targets: ['production', 'preview'],
      sensitive: true,
    });
  });
});
