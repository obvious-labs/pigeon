import { afterEach, describe, expect, it } from 'vitest';

import {
  DEV_ONLY_CREDENTIAL_KEY,
  EMAIL_FROM_DEFAULT,
  EnvError,
  deriveAppUrl,
  isSelfHostedLanding,
  parseCredentialEncryptionKeys,
  parseEmailFrom,
  parseEnv,
  parseTrustedOrigins,
  providerOmissionWarnings,
  repoIsPublic,
  setRepoIsPublicForTests,
} from './env';

const VALID_KEY_1 = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64');
const VALID_KEY_2 = Buffer.from('fedcba9876543210fedcba9876543210', 'utf8').toString('base64');
const VALID_CREDENTIAL_KEYS = `1:${VALID_KEY_1}`;

describe('parseEnv', () => {
  it('defaults to a sandbox-shaped local environment', () => {
    const env = parseEnv({});
    expect(env.appEnv).toBe('sandbox');
    expect(env.appUrl).toBe('http://localhost:3000');
  });

  // OD12-2: the Slack connect credentials are read and validated here, the
  // one file that reads process.env. They are optional at boot (a fork
  // boots without them); the fail-closed posture on deployed environments
  // lives at the connect flow (decision 0016, pinned in
  // src/core/connectors/slack-connect.db.test.ts) — parseEnv's job is to
  // surface whichever spelling the deployment uses, cleanly, to that gate.
  it('surfaces the Slack connect credentials from either spelling, plain winning (OD12-2)', () => {
    expect(parseEnv({}).slackClientId).toBeUndefined();
    expect(parseEnv({}).slackClientSecret).toBeUndefined();
    expect(
      parseEnv({
        SLACK_CLIENT_ID: '1234.pigeon',
        SLACK_CLIENT_SECRET: 'plain-spelling-secret',
      }),
    ).toMatchObject({ slackClientId: '1234.pigeon', slackClientSecret: 'plain-spelling-secret' });
    expect(
      parseEnv({
        SECRET_SLACK_CLIENT_ID: '5678.pigeon',
        SECRET_SLACK_CLIENT_SECRET: 'prefixed-spelling-secret',
      }),
    ).toMatchObject({
      slackClientId: '5678.pigeon',
      slackClientSecret: 'prefixed-spelling-secret',
    });
    expect(
      parseEnv({
        SLACK_CLIENT_ID: '1234.pigeon',
        SLACK_CLIENT_SECRET: 'plain-wins',
        SECRET_SLACK_CLIENT_ID: '5678.pigeon',
        SECRET_SLACK_CLIENT_SECRET: 'prefixed-loses',
      }),
    ).toMatchObject({ slackClientId: '1234.pigeon', slackClientSecret: 'plain-wins' });
  });

  it('still parses production without the optional Slack credentials (OD12-2)', () => {
    // The deploy refuses the connect, not the boot: a production without
    // Slack credentials must come up and honestly refuse, per decision 0016.
    const env = parseEnv({
      VERCEL_ENV: 'production',
      DATABASE_URL: 'postgres://db.example.com:5432/pigeon',
      BETTER_AUTH_SECRET: 'secret',
      RESEND_API_KEY: 're_abc123',
      CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
    });
    expect(env.appEnv).toBe('production');
    expect(env.slackClientId).toBeUndefined();
    expect(env.slackClientSecret).toBeUndefined();
  });

  it('derives ci from the test runner even with a sandbox marker set', () => {
    const env = parseEnv({ VITEST: 'true', SANDBOX_MARKER: 'abc123' });
    expect(env.appEnv).toBe('ci');
  });

  it('falls back to the hosted sender when EMAIL_FROM is unset (DB-1)', () => {
    expect(parseEnv({}).emailFrom).toBe('Pigeon <hello@trypigeon.app>');
  });

  it('accepts a self-hoster EMAIL_FROM as a bare address or a named sender (DB-1)', () => {
    expect(parseEnv({ EMAIL_FROM: 'updates@acme.dev' }).emailFrom).toBe('updates@acme.dev');
    expect(parseEnv({ EMAIL_FROM: 'Acme Mailer <updates@acme.dev>' }).emailFrom).toBe(
      'Acme Mailer <updates@acme.dev>',
    );
  });

  it('refuses a malformed EMAIL_FROM at boot (DB-1)', () => {
    expect(() => parseEnv({ EMAIL_FROM: 'not-an-email' })).toThrow(/EMAIL_FROM/);
    expect(() => parseEnv({ EMAIL_FROM: '<updates@acme.dev>' })).toThrow(/EMAIL_FROM/);
    expect(() => parseEnv({ EMAIL_FROM: 'Acme <updates@acme.dev> extra' })).toThrow(/EMAIL_FROM/);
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
      CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
      GOOGLE_OAUTH_CLIENT_ID: 'id',
      GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
    };
    const deployed = {
      BETTER_AUTH_SECRET: 's3cret',
      RESEND_API_KEY: 're_abc123',
      CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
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

  it('demands auth, Resend, and credential encryption keys in preview (DB-2)', () => {
    const raw = { VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app' };
    expect(() => parseEnv(raw)).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => parseEnv({ ...raw, BETTER_AUTH_SECRET: 's3cret' })).toThrow(/RESEND_API_KEY/);
    expect(() =>
      parseEnv({ ...raw, BETTER_AUTH_SECRET: 's3cret', RESEND_API_KEY: 're_abc123' }),
    ).toThrow(/CREDENTIAL_ENCRYPTION_KEYS/);
    // Google is optional now (DB-2): a fork boots without it and hides the
    // button instead of refusing to start.
    expect(() =>
      parseEnv({
        ...raw,
        BETTER_AUTH_SECRET: 's3cret',
        RESEND_API_KEY: 're_abc123',
        CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
      }),
    ).not.toThrow();
  });

  it('demands the same credentials in production', () => {
    const raw = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://db/pigeon' };
    expect(() => parseEnv(raw)).toThrow(/BETTER_AUTH_SECRET/);
    expect(() =>
      parseEnv({ ...raw, BETTER_AUTH_SECRET: 's3cret', RESEND_API_KEY: 're_abc123' }),
    ).toThrow(/CREDENTIAL_ENCRYPTION_KEYS/);
  });

  it('falls back to DEV_ONLY_CREDENTIAL_KEY in sandbox and ci when CREDENTIAL_ENCRYPTION_KEYS is unset', () => {
    expect(parseEnv({}).credentialEncryptionKeys).toEqual([DEV_ONLY_CREDENTIAL_KEY]);
    expect(parseEnv({ VITEST: 'true' }).credentialEncryptionKeys).toEqual([
      DEV_ONLY_CREDENTIAL_KEY,
    ]);
    expect(DEV_ONLY_CREDENTIAL_KEY.key).toHaveLength(32);
  });

  it('logs one boot line when Google is unset on a deploy, and none when it is set or local (DB-2)', () => {
    const deployed = {
      VERCEL_ENV: 'production',
      DATABASE_URL: 'postgres://db/pigeon',
      BETTER_AUTH_SECRET: 's3cret',
      RESEND_API_KEY: 're_abc123',
      CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
    };
    const omitted = providerOmissionWarnings(parseEnv(deployed));
    expect(omitted).toHaveLength(1);
    expect(omitted[0]).toMatch(/Google/);
    expect(
      providerOmissionWarnings(
        parseEnv({
          ...deployed,
          GOOGLE_OAUTH_CLIENT_ID: 'id',
          GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
        }),
      ),
    ).toEqual([]);
    // Sandbox and CI emulate instead — no deploy, no warning.
    expect(providerOmissionWarnings(parseEnv({}))).toEqual([]);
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

describe('parseEmailFrom (EMAIL_FROM, DB-1)', () => {
  it('pins the hosted default (Q-10)', () => {
    expect(EMAIL_FROM_DEFAULT).toBe('Pigeon <hello@trypigeon.app>');
  });

  it('accepts a bare address or a named sender', () => {
    expect(parseEmailFrom('updates@acme.dev')).toBe('updates@acme.dev');
    expect(parseEmailFrom('Acme Mailer <updates@acme.dev>')).toBe('Acme Mailer <updates@acme.dev>');
  });

  it('falls back to the hosted default when unset or blank', () => {
    expect(parseEmailFrom(undefined)).toBe(EMAIL_FROM_DEFAULT);
    expect(parseEmailFrom('  ')).toBe(EMAIL_FROM_DEFAULT);
  });

  it('refuses anything that is not one of those two shapes', () => {
    expect(() => parseEmailFrom('not-an-email')).toThrow(EnvError);
    expect(() => parseEmailFrom('<updates@acme.dev>')).toThrow(/EMAIL_FROM/);
    expect(() => parseEmailFrom('Acme <updates@acme.dev> extra')).toThrow(/EMAIL_FROM/);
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

describe('deriveAppUrl (DB-4)', () => {
  it('an explicit APP_URL wins, so a self-hosted fork pins its own domain', () => {
    expect(
      deriveAppUrl(
        {
          APP_URL: 'https://inbox.acme.dev',
          VERCEL_PROJECT_PRODUCTION_URL: 'pigeon fork.example',
          VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app',
          VERCEL_URL: 'pigeon-abc.vercel.app',
        },
        'production',
      ),
    ).toBe('https://inbox.acme.dev');
  });

  it('production prefers VERCEL_PROJECT_PRODUCTION_URL before the branch and deployment URLs', () => {
    expect(
      deriveAppUrl(
        {
          VERCEL_PROJECT_PRODUCTION_URL: 'trypigeon.app',
          VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app',
          VERCEL_URL: 'pigeon-abc.vercel.app',
        },
        'production',
      ),
    ).toBe('https://trypigeon.app');
    expect(
      deriveAppUrl(
        { VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app', VERCEL_URL: 'pigeon-abc.vercel.app' },
        'production',
      ),
    ).toBe('https://pigeon-git-main.vercel.app');
    expect(deriveAppUrl({ VERCEL_URL: 'pigeon-abc.vercel.app' }, 'production')).toBe(
      'https://pigeon-abc.vercel.app',
    );
  });

  it('a preview or branch deployment keeps its own URL, never the production domain', () => {
    expect(
      deriveAppUrl(
        {
          VERCEL_PROJECT_PRODUCTION_URL: 'trypigeon.app',
          VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app',
        },
        'preview',
      ),
    ).toBe('https://pigeon-git-main.vercel.app');
    expect(
      deriveAppUrl(
        { VERCEL_PROJECT_PRODUCTION_URL: 'trypigeon.app', VERCEL_URL: 'pigeon-abc.vercel.app' },
        'preview',
      ),
    ).toBe('https://pigeon-abc.vercel.app');
  });

  it('ci and the sandbox stay on localhost', () => {
    expect(deriveAppUrl({}, 'ci')).toBe('http://localhost:3000');
    expect(deriveAppUrl({}, 'sandbox')).toBe('http://localhost:3000');
  });
});

describe('isSelfHostedLanding (the SITE_WIDGET_KEY lever, DB-5 / D-06)', () => {
  const hosted = {
    BETTER_AUTH_SECRET: 's3cret',
    RESEND_API_KEY: 're_abc123',
    CREDENTIAL_ENCRYPTION_KEYS: VALID_CREDENTIAL_KEYS,
    GOOGLE_OAUTH_CLIENT_ID: 'id',
    GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
  };

  it('is true for a production deploy with no widget key (a fork)', () => {
    expect(
      isSelfHostedLanding(
        parseEnv({ VERCEL_ENV: 'production', DATABASE_URL: 'postgres://db/pigeon', ...hosted }),
      ),
    ).toBe(true);
  });

  it('is false when the widget key is set (hosted) or outside production (fork dev/preview)', () => {
    const raw = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://db/pigeon', ...hosted };
    expect(isSelfHostedLanding(parseEnv({ ...raw, SITE_WIDGET_KEY: 'k' }))).toBe(false);
    expect(
      isSelfHostedLanding(
        parseEnv({
          VERCEL_ENV: 'preview',
          VERCEL_BRANCH_URL: 'pigeon-git-main.vercel.app',
          ...hosted,
        }),
      ),
    ).toBe(false);
    expect(isSelfHostedLanding(parseEnv({}))).toBe(false);
  });
});

describe('repoIsPublic (the NEXT_PUBLIC_REPO_IS_PUBLIC gate, DB-7 / D-08)', () => {
  afterEach(() => setRepoIsPublicForTests(undefined));

  it('is off when the flag is unset: the render gate starts closed', () => {
    setRepoIsPublicForTests(undefined);
    expect(repoIsPublic()).toBe(false);
  });

  it('is on when the flag is set, and flips through the one hook every repo-link consumer reads', () => {
    setRepoIsPublicForTests(undefined);
    expect(repoIsPublic()).toBe(false);
    setRepoIsPublicForTests('1');
    expect(repoIsPublic()).toBe(true);
  });
});

describe('parseCredentialEncryptionKeys (CREDENTIAL_ENCRYPTION_KEYS)', () => {
  it('parses single and comma-separated multi-key rings preserving order', () => {
    const single = parseCredentialEncryptionKeys(`1:${VALID_KEY_1}`);
    expect(single).toHaveLength(1);
    expect(single[0]?.id).toBe('1');
    expect(single[0]?.key).toHaveLength(32);

    const ring = parseCredentialEncryptionKeys(` 2:${VALID_KEY_2} , 1:${VALID_KEY_1} `);
    expect(ring.map((k) => k.id)).toEqual(['2', '1']);
    expect(ring[0]?.key.toString('base64')).toBe(VALID_KEY_2);
    expect(ring[1]?.key.toString('base64')).toBe(VALID_KEY_1);
  });

  it('rejects empty, blank, or malformed entries', () => {
    expect(() => parseCredentialEncryptionKeys('')).toThrow(EnvError);
    expect(() => parseCredentialEncryptionKeys('   ')).toThrow(EnvError);
    expect(() => parseCredentialEncryptionKeys('no-colon-here')).toThrow(/<id>:<base64>/);
    expect(() => parseCredentialEncryptionKeys(`:${VALID_KEY_1}`)).toThrow(/<id>:<base64>/);
    expect(() => parseCredentialEncryptionKeys(`1:${VALID_KEY_1}:extra`)).toThrow(/<id>:<base64>/);
    expect(() => parseCredentialEncryptionKeys(`bad id:${VALID_KEY_1}`)).toThrow(/invalid key ID/);
  });

  it('rejects duplicate key IDs', () => {
    expect(() => parseCredentialEncryptionKeys(`1:${VALID_KEY_1},1:${VALID_KEY_2}`)).toThrow(
      /duplicate key ID "1"/,
    );
  });

  it('rejects non-base64 keys and keys that do not decode to exactly 32 bytes', () => {
    const shortKey = Buffer.alloc(16, 1).toString('base64');
    const longKey = Buffer.alloc(48, 2).toString('base64');

    expect(() => parseCredentialEncryptionKeys('1:not!valid!base64')).toThrow(/not valid base64/);
    expect(() => parseCredentialEncryptionKeys(`1:${shortKey}`)).toThrow(/exactly 32 bytes/);
    expect(() => parseCredentialEncryptionKeys(`1:${longKey}`)).toThrow(/exactly 32 bytes/);
  });

  it('never leaks key material in validation error messages', () => {
    const shortSecret = Buffer.from('too-short-secret', 'utf8').toString('base64');
    let caught: unknown;
    try {
      parseCredentialEncryptionKeys(`1:${shortSecret}`);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(EnvError);
    expect((caught as EnvError).message).not.toContain(shortSecret);
  });
});
