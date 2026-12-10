/**
 * The Vercel deploy-button URL (OD-11, btn-url): the link behind every
 * Deploy with Vercel badge — the self-hosting doc, the README, and the home
 * page's open-source section. Pure and constant: the button must never link
 * a fork that cannot boot (out-of-scope wox_n3PbWxDJ), so the env keys it
 * pre-creates are pinned here and deploy-button.test.ts verifies every one
 * against src/env.ts, the contract the app actually validates — the button
 * cannot drift from the env contract without failing the build.
 */

/** The public repository the button clones (links.ts re-exports it). */
export const PUBLIC_REPO_URL = 'https://github.com/obvious-labs/pigeon';

/**
 * The env variables the clone flow pre-creates, required (boot) keys first,
 * then the optionals a self-hoster may set, alphabetically. Deliberately
 * absent:
 * - `DATABASE_URL` — Neon's storage integration injects it (decision D-01).
 * - `SITE_WIDGET_KEY` — the hosted-mode lever (DB-5): a fork must not set it.
 * - `NEXT_PUBLIC_REPO_IS_PUBLIC` — the DB-7 gate the button itself renders
 *   behind; hosted sets it, a fork's build stays unset.
 * - `ALLOW_TEST_SIGNIN`, `ALLOW_FAULT_SWITCHES` — dev-only checker
 *   mechanisms (decision 0010), never for a deployment.
 * - `ENV_ID` and the `VERCEL_*` variables — derived, never entered.
 */
export const DEPLOY_ENV_KEYS = [
  // Boot-required in preview and production (DB-2).
  'BETTER_AUTH_SECRET',
  'RESEND_API_KEY',
  // Optional, alphabetical.
  'AI_GATEWAY_API_KEY',
  'AI_GATEWAY_MODEL',
  'APP_URL',
  'BETTER_AUTH_TRUSTED_ORIGINS',
  'CRON_SECRET',
  'EMAIL_FROM',
  'FEEDBACK_ISSUE_REPO',
  'GITHUB_APP_CLIENT_ID',
  'GITHUB_APP_CLIENT_SECRET',
  'GITHUB_APP_ID',
  'GITHUB_APP_SLUG',
  'GITHUB_PRIVATE_KEY',
  'GOOGLE_OAUTH_CLIENT_ID',
  'GOOGLE_OAUTH_CLIENT_SECRET',
  'NOTION_OAUTH_CLIENT_ID',
  'NOTION_OAUTH_CLIENT_SECRET',
  'SLACK_CLIENT_ID',
  'SLACK_CLIENT_SECRET',
  'SLACK_FEEDBACK_WEBHOOK_URL',
  'SLACK_SIGNING_SECRET',
  'SLACK_SIGNUP_WEBHOOK_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
] as const;

/**
 * The deploy-button URL per Vercel's clone contract: /new/clone with the
 * repository to import, the project name to create, and the env keys to
 * pre-create (comma separated; values are filled in during the flow).
 */
export function deployButtonUrl(): string {
  const params = new URLSearchParams({
    'repository-url': PUBLIC_REPO_URL,
    'project-name': 'pigeon',
    env: DEPLOY_ENV_KEYS.join(','),
  });
  return `https://vercel.com/new/clone?${params.toString()}`;
}
