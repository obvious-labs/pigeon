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
 * The env variables the clone flow pre-creates: the three boot-required keys,
 * in that order. Only these need values at deploy time; Vercel treats every
 * env= key as a required field in the deploy flow, so listing the optional
 * keys would force self-hosters through fields they do not need. They add
 * those later in Project Settings per service, pointed at by the button's
 * envLink. Deliberately absent:
 * - every optional key (AI_GATEWAY_*, APP_URL, CRON_SECRET, the connector
 *   credentials, STRIPE_*) is added in Project Settings when each service is
 *   connected, per the self-hosting doc's environment-variables table.
 * - `DATABASE_URL` — Neon's storage integration injects it (decision D-01).
 * - `SITE_WIDGET_KEY` — the hosted-mode lever (DB-5): a fork must not set it.
 * - `NEXT_PUBLIC_REPO_IS_PUBLIC` — the DB-7 gate the button itself renders
 *   behind; hosted sets it, a fork's build stays unset.
 * - `ALLOW_TEST_SIGNIN`, `ALLOW_FAULT_SWITCHES` — dev-only checker
 *   mechanisms (decision 0010), never for a deployment.
 * - `ENV_ID` and the `VERCEL_*` variables — derived, never entered.
 */
export const DEPLOY_ENV_KEYS = [
  'BETTER_AUTH_SECRET',
  'RESEND_API_KEY',
  'CREDENTIAL_ENCRYPTION_KEYS',
] as const;

/**
 * What the clone flow tells the deployer about the fields it asks for.
 * Vercel has no per-variable notes in the deploy flow, so this one shared
 * description (plus envLink below) is the only affordance the button has.
 */
export const DEPLOY_ENV_DESCRIPTION =
  'Only the three values are required to boot. Add optional keys (Google, Slack, Stripe and the rest) in Project Settings when you connect each service.';

/**
 * Where the deployer reads about every variable the app validates: the
 * self-hosting doc's environment-variables table, the per-variable reference
 * including what Pigeon does when each one is unset.
 */
const DEPLOY_ENV_LINK = '/docs/self-hosting#environment-variables';

/**
 * The deploy-button URL per Vercel's clone contract: /new/clone with the
 * repository to import, the project name to create, the env keys to
 * pre-create (comma separated; values are filled in during the flow), a
 * short description of those fields, and the docs page that explains them.
 */
export function deployButtonUrl(): string {
  const params = new URLSearchParams({
    'repository-url': PUBLIC_REPO_URL,
    'project-name': 'pigeon',
    env: DEPLOY_ENV_KEYS.join(','),
    envDescription: DEPLOY_ENV_DESCRIPTION,
    envLink: DEPLOY_ENV_LINK,
  });
  return `https://vercel.com/new/clone?${params.toString()}`;
}
