import { describe, expect, it } from 'vitest';
import { assertCredentialsForMode } from './credentials';
import { CredentialModeError } from './errors';

describe('assertCredentialsForMode', () => {
  it('refuses a live credential outside production mode', () => {
    expect(() => assertCredentialsForMode('Stripe', { key: 'sk_live_abc123' }, 'emulated')).toThrow(
      CredentialModeError,
    );
    expect(() =>
      assertCredentialsForMode('Stripe', { key: 'sk_live_abc123' }, 'development'),
    ).toThrow(CredentialModeError);
    expect(() => assertCredentialsForMode('Stripe', { key: 'pk_live_abc123' }, 'emulated')).toThrow(
      /pk_live_/,
    );
  });

  it('refuses a test credential in production mode', () => {
    expect(() => assertCredentialsForMode('Stripe', { key: 'sk_test_abc' }, 'production')).toThrow(
      /sk_test_/,
    );
    expect(() => assertCredentialsForMode('Resend', { key: 're_test_abc' }, 'production')).toThrow(
      /re_test_/,
    );
  });

  it('allows a test credential in development mode and a live one in production mode', () => {
    expect(() =>
      assertCredentialsForMode('Stripe', { key: 'sk_test_abc' }, 'development'),
    ).not.toThrow();
    expect(() =>
      assertCredentialsForMode('Stripe', { key: 'sk_live_abc123' }, 'production'),
    ).not.toThrow();
  });

  it('emulated mode needs no credentials at all', () => {
    expect(() => assertCredentialsForMode('Stripe', {}, 'emulated')).not.toThrow();
    expect(() =>
      assertCredentialsForMode('Gmail', { oauthClientId: undefined }, 'emulated'),
    ).not.toThrow();
  });
});
