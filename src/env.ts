import { z } from 'zod';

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
  envId: z.string().min(1),
  databaseUrl: z.string().min(1),
  betterAuthSecret: z.string().min(1).optional(),
  resendApiKey: z.string().min(1).optional(),
  /**
   * Outbound SMTP (decision 0024): production-only, replacing the Resend
   * outbound path. Host and port default to smtp.gmail.com:587 STARTTLS in
   * the adapter; the Workspace app password has no default and no test
   * tier, so env.ts refuses it outside production and demands it in it.
   */
  smtpHost: z.string().min(1).optional(),
  smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
  smtpUser: z.string().min(1).optional(),
  smtpPass: z.string().min(1).optional(),
  googleClientId: z.string().min(1).optional(),
  googleClientSecret: z.string().min(1).optional(),
  /** Optional team-channel Slack incoming webhook for the OD-3 sign-up alert. */
  slackSignupWebhookUrl: z.string().url().optional(),
  /**
   * Optional signing secret for the Slack events route (C-11). When set,
   * every event callback's HMAC is verified; when unset, the emulated
   * intake still works (CI, previews) but production refuses the route.
   */
  slackSigningSecret: z.string().min(1).optional(),
  /**
   * Optional signing secret for the inbound-email intake webhook (C-1). The
   * provider's connection package mints it when the endpoint is registered;
   * the emulated sender script signs with the same value. When unset the
   * intake route refuses the request (503), never an unauthenticated write.
   */
  emailIntakeWebhookSecret: z.string().min(1).optional(),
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
 * Pure parse of a raw environment, so guards are unit-testable without
 * touching real process.env. Throws EnvError naming what is wrong.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const appEnv = deriveAppEnv(raw);

  /**
   * The workspace's secret store injects its names with a SECRET_ prefix,
   * so both spellings are accepted and the plain one wins.
   */
  const smtpUser = raw.SMTP_USER ?? raw.SECRET_SMTP_USER;
  const smtpPass = raw.SMTP_PASS ?? raw.SECRET_SMTP_PASS;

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
    // Decision 0024: the Workspace SMTP app password is a production
    // credential with no test tier, so outside production it is refused at
    // boot — the env-level twin of the adapter's own mode guard.
    if (smtpUser !== undefined || smtpPass !== undefined) {
      throw new EnvError(
        `SMTP_USER/SMTP_PASS are production credentials (decision 0024) and are refused while APP_ENV is ${appEnv}`,
      );
    }
  }

  const databaseUrl = raw.DATABASE_URL ?? 'postgres://localhost:5432/pigeon-ci';
  const appUrl =
    raw.APP_URL ??
    (raw.VERCEL_BRANCH_URL ? `https://${raw.VERCEL_BRANCH_URL}` : undefined) ??
    (appEnv === 'ci'
      ? 'http://localhost:3000'
      : raw.VERCEL_URL
        ? `https://${raw.VERCEL_URL}`
        : 'http://localhost:3000');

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
      'GOOGLE_OAUTH_CLIENT_ID',
      'GOOGLE_OAUTH_CLIENT_SECRET',
    ] as const) {
      if (raw[name] === undefined || raw[name] === '') {
        throw new EnvError(`${name} is required when APP_ENV is ${appEnv}`);
      }
    }
  }

  /**
   * Production signs in for real, and SMTP (decision 0024) is its only
   * outbound path, so production demands the Workspace credentials at boot.
   * RESEND_API_KEY stays in the deployed list above: intake still needs it
   * until the email-path package removes the legacy inbound path.
   */
  if (appEnv === 'production') {
    for (const [name, value] of [
      ['SMTP_USER', smtpUser],
      ['SMTP_PASS', smtpPass],
    ] as const) {
      if (value === undefined || value === '') {
        throw new EnvError(`${name} is required when APP_ENV is production (decision 0024)`);
      }
    }
  }

  const parsed = envSchema.safeParse({
    appEnv,
    appUrl,
    envId: raw.ENV_ID ?? (appEnv === 'sandbox' ? 'local' : appEnv),
    databaseUrl,
    betterAuthSecret: raw.BETTER_AUTH_SECRET,
    resendApiKey: raw.RESEND_API_KEY,
    smtpHost: raw.SMTP_HOST ?? raw.SECRET_SMTP_HOST,
    smtpPort: raw.SMTP_PORT ?? raw.SECRET_SMTP_PORT,
    smtpUser,
    smtpPass,
    googleClientId: raw.GOOGLE_OAUTH_CLIENT_ID,
    googleClientSecret: raw.GOOGLE_OAUTH_CLIENT_SECRET,
    slackSignupWebhookUrl: raw.SLACK_SIGNUP_WEBHOOK_URL,
    slackSigningSecret: raw.SLACK_SIGNING_SECRET,
    emailIntakeWebhookSecret: raw.EMAIL_INTAKE_WEBHOOK_SECRET,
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
    cronSecret: raw.CRON_SECRET,
    // The workspace secret store injects its names with a SECRET_ prefix,
    // so both spellings are accepted and the plain one wins.
    stripeSecretKey: raw.STRIPE_SECRET_KEY ?? raw.SECRET_STRIPE_TEST_SECRET_KEY,
    stripeWebhookSecret: raw.STRIPE_WEBHOOK_SECRET ?? raw.SECRET_STRIPE_WEBHOOK_SECRET,
    allowTestSignIn: raw.ALLOW_TEST_SIGNIN === '1',
    allowFaultSwitches: raw.ALLOW_FAULT_SWITCHES === '1',
  });
  if (!parsed.success) {
    throw new EnvError(`Invalid environment: ${parsed.error.message}`);
  }
  return parsed.data;
}

let cached: Env | undefined;

/** Validated environment. Throws EnvError on any guard violation. */
export function getEnv(): Env {
  cached ??= parseEnv({ ...process.env });
  return cached;
}
