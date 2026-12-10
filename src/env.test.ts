import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from './env';

describe('parseEnv', () => {
  it('defaults to a sandbox-shaped local environment', () => {
    const env = parseEnv({});
    expect(env.appEnv).toBe('sandbox');
    expect(env.appUrl).toBe('http://localhost:3000');
  });

  it('derives ci from the test runner even with a sandbox marker set', () => {
    const env = parseEnv({ VITEST: 'true', SANDBOX_MARKER: 'abc123' });
    expect(env.appEnv).toBe('ci');
  });

  it('derives ci from CI=true when Vercel is not involved', () => {
    const env = parseEnv({ CI: 'true' });
    expect(env.appEnv).toBe('ci');
  });

  it('derives preview and production from VERCEL_ENV', () => {
    // Deployed environments now demand their credentials at boot; the raw
    // envs here carry the full deployed set so the test keeps testing
    // derivation, not the guard (covered separately below).
    const preview = {
      VERCEL_ENV: 'preview',
      VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app',
      BETTER_AUTH_SECRET: 's3cret',
      RESEND_API_KEY: 're_abc123',
      GOOGLE_OAUTH_CLIENT_ID: 'id',
      GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
    };
    const deployed = {
      BETTER_AUTH_SECRET: 's3cret',
      RESEND_API_KEY: 're_abc123',
      GOOGLE_OAUTH_CLIENT_ID: 'id',
      GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
    };
    expect(parseEnv({ ...preview, ...deployed }).appEnv).toBe('preview');
    expect(
      parseEnv({
        VERCEL_ENV: 'production',
        DATABASE_URL: 'postgres://db/pigeon',
        ...deployed,
        // Production now also demands the SMTP credentials (decision 0024);
        // preview must not carry them, so they join the production spread
        // only and the preview assertion above stays a refusal-free parse.
        SMTP_USER: 'pigeon@trypigeon.app',
        SMTP_PASS: 'app-password',
      }).appEnv,
    ).toBe('production');
  });

  it('derives sandbox from the Vercel development env', () => {
    expect(parseEnv({ VERCEL_ENV: 'development' }).appEnv).toBe('sandbox');
  });

  it('throws when production has no database url', () => {
    expect(() => parseEnv({ VERCEL_ENV: 'production' })).toThrow(EnvError);
    expect(() => parseEnv({ VERCEL_ENV: 'production' })).toThrow(/DATABASE_URL/);
  });

  it('throws when production points at localhost', () => {
    const raw = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://localhost:5432/pigeon' };
    expect(() => parseEnv(raw)).toThrow(/localhost/);
  });

  it('throws when a live credential appears outside production', () => {
    const raw = { DATABASE_URL: 'postgres://localhost:5432/pigeon', STRIPE_KEY: 'sk_live_abc123' };
    expect(() => parseEnv(raw)).toThrow(/sk_live_/);
  });

  it('throws when a test credential appears in production', () => {
    const raw = {
      VERCEL_ENV: 'production',
      DATABASE_URL: 'postgres://db/pigeon',
      STRIPE_KEY: 'sk_test_abc',
    };
    expect(() => parseEnv(raw)).toThrow(/sk_test_/);
  });

  it('demands the auth, Resend and Google credentials in preview', () => {
    const raw = { VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app' };
    expect(() => parseEnv(raw)).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => parseEnv({ ...raw, BETTER_AUTH_SECRET: 's3cret' })).toThrow(/RESEND_API_KEY/);
    expect(() =>
      parseEnv({ ...raw, BETTER_AUTH_SECRET: 's3cret', RESEND_API_KEY: 're_abc123' }),
    ).toThrow(/GOOGLE_OAUTH_CLIENT_ID/);
    expect(() =>
      parseEnv({
        ...raw,
        BETTER_AUTH_SECRET: 's3cret',
        RESEND_API_KEY: 're_abc123',
        GOOGLE_OAUTH_CLIENT_ID: 'id',
        GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
      }),
    ).not.toThrow();
  });

  it('demands the same credentials in production', () => {
    const raw = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://db/pigeon' };
    expect(() => parseEnv(raw)).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('demands none of them in ci or sandbox', () => {
    expect(() => parseEnv({})).not.toThrow();
    expect(() => parseEnv({ SANDBOX_MARKER: 'abc123' })).not.toThrow();
  });

  it('refuses the SMTP credentials outside production, in either spelling', () => {
    const plain = { SMTP_USER: 'pigeon@trypigeon.app', SMTP_PASS: 'app-password' };
    const injected = { SECRET_SMTP_USER: 'pigeon@trypigeon.app', SECRET_SMTP_PASS: 'app-password' };
    for (const raw of [plain, injected]) {
      expect(() => parseEnv(raw)).toThrow(/production credentials \(decision 0024\)/);
      const deployedPreview = {
        VERCEL_ENV: 'preview',
        BETTER_AUTH_SECRET: 's3cret',
        RESEND_API_KEY: 're_abc123',
        GOOGLE_OAUTH_CLIENT_ID: 'id',
        GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
      };
      expect(() => parseEnv({ ...deployedPreview, ...raw })).toThrow(EnvError);
    }
  });

  it('demands the SMTP credentials in production, and parses host and port', () => {
    const base = {
      VERCEL_ENV: 'production',
      DATABASE_URL: 'postgres://db/pigeon',
      BETTER_AUTH_SECRET: 's3cret',
      RESEND_API_KEY: 're_abc123',
      GOOGLE_OAUTH_CLIENT_ID: 'id',
      GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
    };
    expect(() => parseEnv(base)).toThrow(/SMTP_USER is required/);
    const parsed = parseEnv({
      ...base,
      SMTP_USER: 'pigeon@trypigeon.app',
      SMTP_PASS: 'app-password',
      SMTP_PORT: '587',
    });
    expect(parsed.smtpUser).toBe('pigeon@trypigeon.app');
    expect(parsed.smtpPort).toBe(587);
  });
});
