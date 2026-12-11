import { z } from 'zod';

import type { CredentialKeyEntry } from '@/core/connectors/crypto';

/**
 * The only file in the repo that reads process.env (enforced by lint).
 *
 * Validation is lazy on purpose: `next build` runs on Vercel before every
 * environment variable exists, and deploy parity (docs/decisions/0001)
 * requires the build to succeed with no secrets. Guard violations fail
 * loudly the first time the env is actually used — at boot for server
 * code that calls getEnv() at startup, never buried mid-request.
 */

type AppEnv = 'sandbox' | 'ci' | 'preview' | 'production';

const appEnvSchema = z.enum(['sandbox', 'ci', 'preview', 'production']);

const envSchema = z.object({
  appEnv: appEnvSchema,
  appUrl: z.string().url(),
  /**
   * Extra trusted auth origins, parsed from BETTER_AUTH_TRUSTED_ORIGINS
   * (comma separated). The deploy-time override for hosts a deployment
   * serves but code cannot name — a preview domain checker sign-ins run
   * on, say. Validated at boot: a malformed entry fails the deploy, never
   * silently half-trusts an origin.
   */
  authTrustedOrigins: z.array(z.string().url()),
  envId: z.string().min(1),
  databaseUrl: z.string().min(1),
  /**
   * The one sender identity every outbound email carries (Q-10),
   * parsed from EMAIL_FROM. Unset, it is the hosted product's address —
   * so a fork that sets only the two required vars behaves like the hosted
   * deployment, and a self-hoster re-sends from their own address instead.
   */
  emailFrom: z.string().min(1),
  betterAuthSecret: z.string().min(1).optional(),
  /**
   * AES-256-GCM key ring for connector credentials at rest, parsed from
   * CREDENTIAL_ENCRYPTION_KEYS (`<id>:<base64-32-bytes>`, comma-separated).
   * Required in preview and production; sandbox and CI fall back to
   * DEV_ONLY_CREDENTIAL_KEY. The first entry encrypts; all entries decrypt.
   */
  credentialEncryptionKeys: z
    .array(
      z.object({
        id: z.string().min(1),
        key: z.instanceof(Buffer),
      }),
    )
    .min(1),
  resendApiKey: z.string().min(1).optional(),
  googleClientId: z.string().min(1).optional(),
  googleClientSecret: z.string().min(1).optional(),
  /**
   * True once Google approves OAuth verification of Pigeon's own client
   *. While false, the hosted Connectors page prepares people
   * for Google's "unverified app" warning on the Connect Gmail card; flipping
   * GOOGLE_OAUTH_VERIFIED to 1 hides that alert — an env change, never a
   * code change.
   */
  googleOauthVerified: z.boolean(),
  /** Optional team-channel Slack incoming webhook for the sign-up alert. */
  slackSignupWebhookUrl: z.string().url().optional(),
  /**
   * Optional signing secret for the Slack events route (C-11). When set,
   * every event callback's HMAC is verified; when unset, the emulated
   * intake still works (CI, previews) but production refuses the route.
   */
  slackSigningSecret: z.string().min(1).optional(),
  // The real Ami model's gateway credentials (decision 0005). Optional so
  // builds and emulated environments need nothing; the real adapter refuses
  // to run while either is unset.
  aiGatewayApiKey: z.string().min(1).optional(),
  aiGatewayModel: z.string().min(1).optional(),
  /**
   * Optional GitHub App credentials for the feedback delivery
   * (woc_feedbackDeliv1): one issue per feedback note on obvious-labs/pigeon.
   * The key may arrive with escaped newlines, which the GitHub adapter
   * normalizes. Unset (development, CI) skips the issue and logs.
   */
  githubAppId: z.string().min(1).optional(),
  githubPrivateKey: z.string().min(1).optional(),
  /** Optional slug of the installed GitHub App (the connectors page's install URL, W-56). */
  githubAppSlug: z.string().min(1).optional(),
  /**
   * Optional GitHub App OAuth client credentials, required by the connect
   * callback's user-authorization proof (red team audit finding 3):
   * exchange the install trip's user code, then confirm the installation in
   * GET /user/installations before connecting. Unset, the connect callback
   * refuses every connection rather than connecting without proof.
   */
  githubAppClientId: z.string().min(1).optional(),
  githubAppClientSecret: z.string().min(1).optional(),
  /** Optional Slack app credentials for the connectors page's OAuth flow (W-53). */
  slackClientId: z.string().min(1).optional(),
  slackClientSecret: z.string().min(1).optional(),
  /**
   * Optional Notion integration credentials for the connectors page's OAuth
   * flow (W-55, decision 0019). Unset, a deployed environment refuses with
   * the decision 0017 words; set, Connect Notion runs the real read-only
   * OAuth flow.
   */
  notionClientId: z.string().min(1).optional(),
  notionClientSecret: z.string().min(1).optional(),
  /** Optional #feedback-bugs incoming webhook for the feedback delivery. */
  slackFeedbackWebhookUrl: z.string().url().optional(),
  /**
   * Optional `owner/repo` the feedback delivery files issues on
   *. Unset, the GitHub half of the delivery is skipped —
   * the destination is never guessed, so a public deployment cannot turn
   * user feedback into public issues. Hosted sets it to a private repo.
   */
  feedbackIssueRepo: z
    .string()
    .regex(/^[^/\s]+\/[^/\s]+$/, 'FEEDBACK_ISSUE_REPO must be `owner/repo`')
    .optional(),
  /**
   * Optional key for the dogfooding widget launcher on the public site
   *. Set only on the hosted deployment; unset anywhere else
   * (forks, localhost, previews) means the site loads no widget.
   */
  siteWidgetKey: z.string().min(1).optional(),
  // The bearer secret Vercel cron sends to the /api/cron routes and a
  // checker sends to run a job on demand (decision 0007). Optional so the
  // build and every other feature work without it; the routes refuse to
  // run while it is unset, so an unauthenticated cron is impossible.
  cronSecret: z.string().min(1).optional(),
  /**
   * Pigeon's own Stripe Billing key (decision 0006). Test mode only, in
   * every environment including production — no real card is ever charged
   * (W-77). Optional so builds, CI and emulated runs need nothing; the
   * billing adapter refuses to construct without it outside emulated mode.
   */
  stripeSecretKey: z
    .string()
    .min(1)
    .refine((key) => key.startsWith('sk_test_'), {
      message: 'Pigeon billing runs Stripe test mode only (decision 0006); sk_live_ is refused.',
    })
    .optional(),
  /** The signing secret Stripe sends with billing webhook deliveries. Optional; the route refuses to run while it is unset. */
  stripeWebhookSecret: z.string().min(1).optional(),
  // Dev-only checker mechanism (decision 0010): the test-sign-in route
  // serves only when this is set AND the environment is not deployed.
  allowTestSignIn: z.boolean(),
  allowFaultSwitches: z.boolean(),
  /**
   * Preview-only checker mechanism: arms the dev fault route on Vercel
   * preview deployments (with real provider credentials behind it), so a
   * checker can force a needs-attention state without the provider
   * dashboard. Sandbox keeps ALLOW_FAULT_SWITCHES; production refuses
   * regardless — there the route's literal 404 is the whole defense.
   */
  allowPreviewFaultSwitches: z.boolean(),
});

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvError';
  }
}

/** Key prefixes that mark a credential as live/production money or data. */
const LIVE_CREDENTIAL_PREFIXES = ['sk_live_', 'pk_live_', 're_live_'] as const;

/** Key prefixes that mark a credential as a test-mode credential. */
const TEST_CREDENTIAL_PREFIXES = ['sk_test_', 'pk_test_', 're_test_'] as const;

/**
 * Derives APP_ENV. Precedence (see references/environments.md):
 * test runner and CI first, then Vercel's VERCEL_ENV, then the sandbox
 * marker that `dev:up` writes, defaulting to sandbox for plain local dev.
 */
function deriveAppEnv(raw: Record<string, string | undefined>): AppEnv {
  if (raw.VITEST === 'true' || raw.VITEST_WORKER_ID !== undefined) return 'ci';
  if (raw.CI === 'true' && raw.VERCEL_ENV === undefined) return 'ci';
  switch (raw.VERCEL_ENV) {
    case 'production':
      return 'production';
    case 'preview':
      return 'preview';
    case 'development':
      return 'sandbox';
  }
  if (raw.SANDBOX_MARKER !== undefined) return 'sandbox';
  return 'sandbox';
}

/**
 * Derives the app's public URL — the base sign-in links and OAuth
 * redirects are built on (decision D-05). An explicit APP_URL
 * wins, so a self-hosted fork pins its own domain. On Vercel, production
 * prefers VERCEL_PROJECT_PRODUCTION_URL — the project's stable domain,
 * e.g. trypigeon.app — before the branch and per-deployment URLs, so a
 * sign-in link minted during a deploy lands on the domain that still
 * resolves tomorrow instead of a deployment URL that stops existing.
 * Preview and branch deployments keep their own URL and never claim the
 * production domain. CI and sandboxes run on localhost.
 */
export function deriveAppUrl(raw: Record<string, string | undefined>, appEnv: AppEnv): string {
  if (raw.APP_URL) return raw.APP_URL;
  if (appEnv === 'ci') return 'http://localhost:3000';
  const stableProductionUrl =
    appEnv === 'production' && raw.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${raw.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined;
  return (
    stableProductionUrl ??
    (raw.VERCEL_BRANCH_URL ? `https://${raw.VERCEL_BRANCH_URL}` : undefined) ??
    (raw.VERCEL_URL ? `https://${raw.VERCEL_URL}` : 'http://localhost:3000')
  );
}

/**
 * Pure parse of BETTER_AUTH_TRUSTED_ORIGINS (comma separated origins) — the
 * deploy-time half of the trusted-origin list (src/auth/index.ts holds the
 * code half). A trailing slash is normalized away; anything that is not a
 * bare http(s) origin throws EnvError at boot, naming the bad entry, per the
 * env.ts contract (fail loudly before any request is served).
 */
export function parseTrustedOrigins(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return [];
  return raw.split(',').map((entry) => {
    const origin = entry.trim().replace(/\/+$/, '');
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new EnvError(`BETTER_AUTH_TRUSTED_ORIGINS entry "${origin}" is not a URL`);
    }
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.pathname !== '/' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      throw new EnvError(
        `BETTER_AUTH_TRUSTED_ORIGINS entry "${origin}" must be a bare origin like https://trypigeon.app`,
      );
    }
    return origin;
  });
}

/** The hosted product's sender, used whenever EMAIL_FROM is unset (Q-10). */
export const EMAIL_FROM_DEFAULT = 'Pigeon <hello@trypigeon.app>';

const EMAIL_FROM_BARE = /^[^\s<>@]+@[^\s<>@]+$/;
const EMAIL_FROM_NAMED = /^(?<name>[^<>]*?)<\s*(?<address>[^\s<>@]+@[^\s<>@]+)\s*>$/;

/**
 * Pure parse of EMAIL_FROM — a bare address or a named sender like
 * "Pigeon <hello@trypigeon.app>". Unset or blank falls back to the hosted
 * default so a fork boots with the two required vars alone; anything
 * else that is not one of those two shapes throws EnvError at boot, naming
 * the variable, per the env.ts contract.
 */
export function parseEmailFrom(raw: string | undefined): string {
  if (raw === undefined || raw.trim() === '') return EMAIL_FROM_DEFAULT;
  const value = raw.trim();
  if (EMAIL_FROM_BARE.test(value)) return value;
  const name = value.match(EMAIL_FROM_NAMED)?.groups?.name;
  if (name !== undefined && name.trim() !== '') return value;
  throw new EnvError(
    'EMAIL_FROM must be a bare address or a named sender like "Pigeon <hello@trypigeon.app>"',
  );
}

/**
 * Fixed fallback auth secret for sandbox and CI only (matching the
 * DEV_ONLY_CREDENTIAL_KEY precedent below). Preview and production require
 * BETTER_AUTH_SECRET at boot, so cookies or export-link tokens signed with
 * this value never leave a sandbox.
 */
export const DEV_ONLY_AUTH_SECRET = 'dev-only-pigeon-sandbox-secret';

/**
 * Fixed 32-byte fallback key for sandbox and CI only (matching the
 * DEV_ONLY_AUTH_SECRET precedent above). Preview and
 * production require CREDENTIAL_ENCRYPTION_KEYS at boot.
 */
export const DEV_ONLY_CREDENTIAL_KEY: CredentialKeyEntry = {
  id: 'dev',
  key: Buffer.from('pigeon-dev-only-credential-key!!', 'utf8'),
};

const CREDENTIAL_KEY_ID_RE = /^[A-Za-z0-9_-]+$/;
const CREDENTIAL_KEY_BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const CREDENTIAL_KEY_BYTES = 32;

/**
 * Pure parse of CREDENTIAL_ENCRYPTION_KEYS (`<id>:<base64-32-bytes>`,
 * comma-separated). Validates unique key IDs and exact 32-byte decoded key
 * lengths, throwing EnvError without leaking key material on failure.
 */
export function parseCredentialEncryptionKeys(raw: string): CredentialKeyEntry[] {
  const trimmed = raw.trim();
  if (trimmed === '') {
    throw new EnvError('CREDENTIAL_ENCRYPTION_KEYS must contain at least one <id>:<base64> entry');
  }

  const seenIds = new Set<string>();
  return trimmed.split(',').map((segment, index) => {
    const entry = segment.trim();
    const colonIndex = entry.indexOf(':');
    if (colonIndex <= 0 || colonIndex !== entry.lastIndexOf(':')) {
      throw new EnvError(
        `CREDENTIAL_ENCRYPTION_KEYS entry #${index + 1} must use the format <id>:<base64>`,
      );
    }

    const id = entry.slice(0, colonIndex).trim();
    const encodedKey = entry.slice(colonIndex + 1).trim();

    if (!CREDENTIAL_KEY_ID_RE.test(id)) {
      throw new EnvError(
        `CREDENTIAL_ENCRYPTION_KEYS entry #${index + 1} has an invalid key ID "${id}"`,
      );
    }
    if (seenIds.has(id)) {
      throw new EnvError(`CREDENTIAL_ENCRYPTION_KEYS contains duplicate key ID "${id}"`);
    }
    seenIds.add(id);

    if (!CREDENTIAL_KEY_BASE64_RE.test(encodedKey)) {
      throw new EnvError(`CREDENTIAL_ENCRYPTION_KEYS key "${id}" is not valid base64`);
    }

    const key = Buffer.from(encodedKey, 'base64');
    if (
      key.length !== CREDENTIAL_KEY_BYTES ||
      key.toString('base64').replace(/=+$/, '') !== encodedKey.replace(/=+$/, '')
    ) {
      throw new EnvError(
        `CREDENTIAL_ENCRYPTION_KEYS key "${id}" must decode to exactly ${CREDENTIAL_KEY_BYTES} bytes`,
      );
    }

    return { id, key };
  });
}

/**
 * Pure parse of a raw environment, so guards are unit-testable without
 * touching real process.env. Throws EnvError naming what is wrong.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const appEnv = deriveAppEnv(raw);

  if (appEnv === 'production') {
    if (raw.DATABASE_URL === undefined || raw.DATABASE_URL === '') {
      throw new EnvError('DATABASE_URL is required in production');
    }
    if (raw.DATABASE_URL.includes('localhost') || raw.DATABASE_URL.includes('127.0.0.1')) {
      throw new EnvError('DATABASE_URL must not point at localhost in production');
    }
    for (const prefix of TEST_CREDENTIAL_PREFIXES) {
      for (const [name, value] of Object.entries(raw)) {
        // Decision 0006: Pigeon's own billing runs Stripe test mode everywhere
        // in v1, so the billing key's sk_test_ value in production is correct,
        // not a misconfiguration. Every other test credential stays refused.
        if (name === 'STRIPE_SECRET_KEY' || name === 'SECRET_STRIPE_TEST_SECRET_KEY') continue;
        if (value !== undefined && value.startsWith(prefix)) {
          throw new EnvError(`Test credential ${name} (prefix ${prefix}) is set in production`);
        }
      }
    }
  } else {
    for (const prefix of LIVE_CREDENTIAL_PREFIXES) {
      for (const [name, value] of Object.entries(raw)) {
        if (value !== undefined && value.startsWith(prefix)) {
          throw new EnvError(
            `Live credential ${name} (prefix ${prefix}) is set while APP_ENV is ${appEnv}`,
          );
        }
      }
    }
  }

  const databaseUrl = raw.DATABASE_URL ?? 'postgres://localhost:5432/pigeon-ci';
  const appUrl = deriveAppUrl(raw, appEnv);

  /**
   * Deployed environments sign in for real: magic links go out through Resend
   * and Google OAuth needs its pair (decision 0003, 0004). CI and sandboxes
   * emulate instead, so no credential is required there. Failing at boot —
   * not mid-request — is the env.ts contract.
   */
  if (appEnv === 'preview' || appEnv === 'production') {
    for (const name of [
      'BETTER_AUTH_SECRET',
      'RESEND_API_KEY',
      'CREDENTIAL_ENCRYPTION_KEYS',
    ] as const) {
      if (raw[name] === undefined || raw[name].trim() === '') {
        throw new EnvError(`${name} is required when APP_ENV is ${appEnv}`);
      }
    }
    // Google OAuth is optional: the sign-in screen hides its button
    // when either credential is unset, and the omission is logged once at
    // boot (providerOmissionWarnings, via getEnv) — never per request.
  }

  const credentialEncryptionKeys =
    raw.CREDENTIAL_ENCRYPTION_KEYS !== undefined && raw.CREDENTIAL_ENCRYPTION_KEYS !== ''
      ? parseCredentialEncryptionKeys(raw.CREDENTIAL_ENCRYPTION_KEYS)
      : [DEV_ONLY_CREDENTIAL_KEY];

  const parsed = envSchema.safeParse({
    appEnv,
    appUrl,
    authTrustedOrigins: parseTrustedOrigins(raw.BETTER_AUTH_TRUSTED_ORIGINS),
    envId: raw.ENV_ID ?? (appEnv === 'sandbox' ? 'local' : appEnv),
    databaseUrl,
    emailFrom: parseEmailFrom(raw.EMAIL_FROM),
    betterAuthSecret: raw.BETTER_AUTH_SECRET,
    credentialEncryptionKeys,
    resendApiKey: raw.RESEND_API_KEY,
    googleClientId: raw.GOOGLE_OAUTH_CLIENT_ID,
    googleClientSecret: raw.GOOGLE_OAUTH_CLIENT_SECRET,
    slackSignupWebhookUrl: raw.SLACK_SIGNUP_WEBHOOK_URL,
    slackSigningSecret: raw.SLACK_SIGNING_SECRET,
    aiGatewayApiKey: raw.AI_GATEWAY_API_KEY,
    aiGatewayModel: raw.AI_GATEWAY_MODEL,
    /**
     * The workspace's secret store injects its names with a SECRET_ prefix,
     * so both spellings are accepted and the plain one wins.
     */
    githubAppId: raw.GITHUB_APP_ID ?? raw.SECRET_GITHUB_APP_ID,
    githubPrivateKey: raw.GITHUB_PRIVATE_KEY ?? raw.SECRET_GITHUB_PRIVATE_KEY,
    githubAppSlug: raw.GITHUB_APP_SLUG ?? raw.SECRET_GITHUB_APP_SLUG,
    githubAppClientId: raw.GITHUB_APP_CLIENT_ID ?? raw.SECRET_GITHUB_APP_CLIENT_ID,
    githubAppClientSecret: raw.GITHUB_APP_CLIENT_SECRET ?? raw.SECRET_GITHUB_APP_CLIENT_SECRET,
    slackClientId: raw.SLACK_CLIENT_ID ?? raw.SECRET_SLACK_CLIENT_ID,
    slackClientSecret: raw.SLACK_CLIENT_SECRET ?? raw.SECRET_SLACK_CLIENT_SECRET,
    notionClientId: raw.NOTION_OAUTH_CLIENT_ID ?? raw.SECRET_NOTION_OAUTH_CLIENT_ID,
    notionClientSecret: raw.NOTION_OAUTH_CLIENT_SECRET ?? raw.SECRET_NOTION_OAUTH_CLIENT_SECRET,
    slackFeedbackWebhookUrl:
      raw.SLACK_FEEDBACK_WEBHOOK_URL ?? raw.SECRET_SLACK_FEEDBACK_WEBHOOK_URL,
    feedbackIssueRepo: raw.FEEDBACK_ISSUE_REPO,
    siteWidgetKey: raw.SITE_WIDGET_KEY,
    cronSecret: raw.CRON_SECRET,
    // The workspace secret store injects its names with a SECRET_ prefix,
    // so both spellings are accepted and the plain one wins.
    stripeSecretKey: raw.STRIPE_SECRET_KEY ?? raw.SECRET_STRIPE_TEST_SECRET_KEY,
    stripeWebhookSecret: raw.STRIPE_WEBHOOK_SECRET ?? raw.SECRET_STRIPE_WEBHOOK_SECRET,
    allowTestSignIn: raw.ALLOW_TEST_SIGNIN === '1',
    allowFaultSwitches: raw.ALLOW_FAULT_SWITCHES === '1',
    allowPreviewFaultSwitches: raw.ALLOW_PREVIEW_FAULT_SWITCHES === '1',
    googleOauthVerified: raw.GOOGLE_OAUTH_VERIFIED === '1',
  });
  if (!parsed.success) {
    throw new EnvError(`Invalid environment: ${parsed.error.message}`);
  }
  return parsed.data;
}

let cached: Env | undefined;

/**
 * The optional-provider omissions a deployed boot should announce,
 * as one line each — pure so tests read the decision, not console output.
 * Sandbox and CI emulate instead, so only preview and production warn.
 */
export function providerOmissionWarnings(env: Env): string[] {
  if (env.appEnv !== 'preview' && env.appEnv !== 'production') return [];
  if (!env.googleClientId || !env.googleClientSecret) {
    return [
      'Google OAuth is not configured (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET unset): Continue with Google is hidden and email sign-in links still work.',
    ];
  }
  return [];
}

/** Validated environment. Throws EnvError on any guard violation. */
export function getEnv(): Env {
  if (cached === undefined) {
    cached = parseEnv({ ...process.env });
    // Boot, once per process (the cache below never re-parses) — never per
    // request.
    for (const warning of providerOmissionWarnings(cached)) {
      console.warn(`[env] ${warning}`);
    }
  }
  return cached;
}

/**
 * Whether the GitHub repository is publicly visible. The repository is
 * private until the open-source launch, and every GitHub link on the public
 * site is gated on this flag so the site never links a 404 a visitor cannot
 * open. Launch day is a config flip: set NEXT_PUBLIC_REPO_IS_PUBLIC=1 in
 * the Vercel project environment and redeploy — no edit. NEXT_PUBLIC_ so
 * the value inlines into client bundles (the site header is a client
 * component); a function so tests can flip it per render.
 */
export function repoIsPublic(): boolean {
  return process.env.NEXT_PUBLIC_REPO_IS_PUBLIC === '1';
}

/**
 * Test hook for the launch flag: tests may not touch process.env (lint),
 * so they flip the flag through env.ts, its only reader.
 */
export function setRepoIsPublicForTests(value: '1' | undefined): void {
  if (value === undefined) {
    delete process.env.NEXT_PUBLIC_REPO_IS_PUBLIC;
  } else {
    process.env.NEXT_PUBLIC_REPO_IS_PUBLIC = value;
  }
}

/**
 * The self-hosted landing lever (decision D-06): there is no
 * SITE_MODE env. A deployment is self-hosted when it serves production
 * without the hosted product's SITE_WIDGET_KEY — the same var whose
 * presence is the widget launcher's only gate. Hosted (trypigeon.app) sets
 * the key, so its landing page and widget are unchanged; a fork sets none,
 * so its / redirects to /sign-in and it loads no widget. Previews and local
 * dev keep the marketing page either way: the lever reads only deployments.
 */
export function isSelfHostedLanding(env: Pick<Env, 'appEnv' | 'siteWidgetKey'>): boolean {
  return env.appEnv === 'production' && env.siteWidgetKey === undefined;
}

/**
 * Test hook for the landing lever (same rule as setRepoIsPublicForTests):
 * undefined restores the lever's own judgment from the parsed env.
 */
export function setSelfHostedLandingForTests(value: boolean | undefined): void {
  selfHostedLandingOverride = value;
}

let selfHostedLandingOverride: boolean | undefined;

/**
 * The lever as the edges read it, override applied. The override is a
 * module variable, not process.env, because the lever's inputs are parsed
 * env values, not raw variables.
 */
export function selfHostedLanding(env: Pick<Env, 'appEnv' | 'siteWidgetKey'>): boolean {
  if (selfHostedLandingOverride !== undefined) return selfHostedLandingOverride;
  return isSelfHostedLanding(env);
}
