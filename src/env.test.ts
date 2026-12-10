import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv, parseTrustedOrigins } from './env';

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

  it('pins the feedback and widget env gates off when unset (todo_UrUPmVH0)', () => {
    const env = parseEnv({});
    expect(env.feedbackIssueRepo).toBeUndefined();
    expect(env.siteWidgetKey).toBeUndefined();
  });

  it('accepts FEEDBACK_ISSUE_REPO as owner/repo and SITE_WIDGET_KEY as the widget key', () => {
    const env = parseEnv({ FEEDBACK_ISSUE_REPO: 'acme/pigeon-feedback', SITE_WIDGET_KEY: 'k' });
    expect(env.feedbackIssueRepo).toBe('acme/pigeon-feedback');
    expect(env.siteWidgetKey).toBe('k');
  });

  it('defaults GOOGLE_OAUTH_VERIFIED to false and accepts a 1 while verification is pending (todo_CeWSYDVo)', () => {
    expect(parseEnv({}).googleOauthVerified).toBe(false);
    expect(parseEnv({ GOOGLE_OAUTH_VERIFIED: '1' }).googleOauthVerified).toBe(true);
    expect(parseEnv({ GOOGLE_OAUTH_VERIFIED: 'true' }).googleOauthVerified).toBe(false);
  });

  it('refuses a FEEDBACK_ISSUE_REPO that is not owner/repo', () => {
    expect(() => parseEnv({ FEEDBACK_ISSUE_REPO: 'https://github.com/acme/pigeon' })).toThrow(
      /owner\/repo/,
    );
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
      parseEnv({ VERCEL_ENV: 'production', DATABASE_URL: 'postgres://db/pigeon', ...deployed })
        .appEnv,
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

  it('parses BETTER_AUTH_TRUSTED_ORIGINS into the env (todo_EtYEkTOx)', () => {
    const env = parseEnv({
      BETTER_AUTH_TRUSTED_ORIGINS: ' https://trypigeon.app/ ,https://preview.trypigeon.app',
    });
    expect(env.authTrustedOrigins).toEqual([
      'https://trypigeon.app',
      'https://preview.trypigeon.app',
    ]);
    expect(parseEnv({}).authTrustedOrigins).toEqual([]);
  });

  it('refuses a malformed BETTER_AUTH_TRUSTED_ORIGINS entry at boot', () => {
    expect(() => parseEnv({ BETTER_AUTH_TRUSTED_ORIGINS: 'trypigeon.app' })).toThrow(EnvError);
    expect(() =>
      parseEnv({ BETTER_AUTH_TRUSTED_ORIGINS: 'https://trypigeon.app/sign-in' }),
    ).toThrow(/bare origin/);
  });
});

describe('parseTrustedOrigins (BETTER_AUTH_TRUSTED_ORIGINS)', () => {
  it('is empty when unset or blank', () => {
    expect(parseTrustedOrigins(undefined)).toEqual([]);
    expect(parseTrustedOrigins('')).toEqual([]);
    expect(parseTrustedOrigins('  ')).toEqual([]);
  });

  it('splits on commas, trims and strips a trailing slash', () => {
    expect(parseTrustedOrigins(' https://trypigeon.app, https://preview.trypigeon.app/')).toEqual([
      'https://trypigeon.app',
      'https://preview.trypigeon.app',
    ]);
  });

  it('refuses entries that are not bare origins', () => {
    expect(() => parseTrustedOrigins('trypigeon.app')).toThrow(/not a URL/);
    expect(() => parseTrustedOrigins('https://trypigeon.app/sign-in')).toThrow(/bare origin/);
    expect(() => parseTrustedOrigins('javascript:alert(1)')).toThrow(/bare origin/);
  });
});
