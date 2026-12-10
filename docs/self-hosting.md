# Self-hosting

Self-hosted Pigeon runs on **Vercel with Neon Postgres**, and only there.
The build, the cron jobs, the AI Gateway and the database all come from your
own Vercel account, so there are no servers to run and no scheduler to set up.

## What you need

| Service                      | Used for                                       | Required?                         |
| ---------------------------- | ---------------------------------------------- | --------------------------------- |
| Vercel                       | Hosting, cron jobs, AI Gateway                 | Yes                               |
| Neon Postgres (Marketplace)  | All data                                       | Yes                               |
| Resend                       | Magic-link sign-in, outbound email, inbound email | Yes                            |
| Google Cloud OAuth client    | "Continue with Google" and the Gmail connector | Yes on deployments                |
| Vercel AI Gateway key        | Ami's model calls                              | Yes, or Ami can't sort or draft   |
| Slack app                    | Slack connector                                | Only to connect Slack             |
| GitHub App                   | GitHub connector, flocks, feedback delivery    | Only to connect GitHub            |
| Notion integration           | Notion connector (read-only)                   | Only to connect Notion            |
| Stripe (test mode)           | Pigeon's own subscription billing              | Only for the billing screens      |

## Deploying to Vercel

1. **Fork the repo** and import it as a Vercel project. `vercel.json` already
   sets the build command (`pnpm db:migrate && pnpm build`), the function
   timeouts, and the cron schedules.
2. **Add a database.** Install Neon from the Vercel Marketplace, which injects
   `DATABASE_URL` per environment. Migrations run on every deploy, before the
   build, so the first deploy creates the schema.
3. **Set the environment variables** below for Production (and Preview, if you
   use preview deploys).
4. **Deploy.** Then register the webhooks (next section).
5. **Sign in** at your domain with a magic link or Google. A first sign-in walks
   the setup that creates a workspace.

`pnpm vercel:doctor` compares the live project's settings with
`scripts/vercel/expected-settings.ts` (it needs `VERCEL_TOKEN`).

<!-- TODO(open-source): scripts/vercel/expected-settings.ts and the doctor are
written for the maintainers' project. Check they work for a fork, or mark them
maintainers-only. -->

### Environment variables

`src/env.ts` is the source of truth: every variable is validated there, with a
comment. Preview and production refuse to boot without the two marked
**boot** (DB-2); Google OAuth is optional — unset, the sign-in screen hides
its button and the omission is logged once at startup.

| Variable                                          | Purpose                                                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                    | Postgres connection string (pooled). Can't be localhost in production.                   |
| `APP_URL`                                         | Public base URL. Derived from Vercel's URLs when unset.                                  |
| `BETTER_AUTH_SECRET` **boot**                     | Session signing secret: `openssl rand -base64 32`.                                       |
| `RESEND_API_KEY` **boot**                         | Outbound email and magic links.                                                          |
| `EMAIL_FROM`                                      | Sender identity on every outbound email (DB-1). Unset, the hosted address is used.       |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET`              | Optional (DB-2): Google sign-in. Unset, the Continue with Google button hides. Redirect URI: `<APP_URL>/api/auth/callback/google`. |
| `CRON_SECRET`                                     | Bearer token for `/api/cron/*`. Unset, every job refuses to run (503).                   |
| `AI_GATEWAY_API_KEY`, `AI_GATEWAY_MODEL`          | Ami's model, through the Vercel AI Gateway.                                              |
| `EMAIL_INTAKE_WEBHOOK_SECRET`                     | Verifies inbound email (Standard Webhooks `whsec_…`). Unset, intake refuses everything.  |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`          | Slack connector OAuth.                                                                   |
| `SLACK_SIGNING_SECRET`                            | Verifies Slack events. Production refuses Slack events without it.                       |
| `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY`, `GITHUB_APP_SLUG` | The GitHub App Pigeon acts as.                                                    |
| `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` | Proves the installing user during GitHub connect. Unset, GitHub connect refuses.        |
| `NOTION_OAUTH_CLIENT_ID`, `NOTION_OAUTH_CLIENT_SECRET` | Notion connector OAuth.                                                             |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`      | Pigeon's own billing. **Test-mode keys only**; `sk_live_` is refused.                   |
| `SLACK_SIGNUP_WEBHOOK_URL`                        | Optional: posts to your team's Slack when someone signs up.                              |
| `SLACK_FEEDBACK_WEBHOOK_URL`                      | Optional: posts feedback notes to your team's Slack.                                     |

<!-- TODO(open-source): feedback delivery files GitHub issues on a hard-coded
repo (FEEDBACK_ISSUE_REPO in src/integrations/feedback-delivery/message.ts).
Make the target repo a variable, document it here, and default it to off. -->

**Credential guards.** Outside production, Pigeon refuses any key starting
with `sk_live_`, `pk_live_`, or `re_live_`. In production it refuses test keys,
except the Stripe billing key, which is test mode everywhere in v1
(decision 0006).

### Webhooks

| Provider        | Endpoint                                   | Set up by                                                    |
| --------------- | ------------------------------------------ | ------------------------------------------------------------ |
| Inbound email   | `/api/integrations/email/events`           | Your email provider's inbound route, signed with `EMAIL_INTAKE_WEBHOOK_SECRET` |
| Slack           | `/api/integrations/slack/events`           | The Slack app's Event Subscriptions                          |
| Stripe          | `/api/webhooks/stripe`                     | The Stripe dashboard for now. `scripts/stripe/setup-webhook.ts --dry-run` prints the plan, but registration isn't wired up yet |

OAuth callbacks to register with each provider are under
`/api/connectors/<provider>/callback` (Gmail, Slack, Notion, GitHub).

<!-- TODO(open-source): finish scripts/stripe/setup-webhook.ts (AGENTS.md
principle 8 says webhook plumbing is repo code, never a dashboard click). -->

## Upgrading

Pull the new version and deploy. Migrations run before the new code, and every
schema change is expand-then-contract, so the running version keeps working
while the migration applies. Read the release notes for anything marked as a
manual step.

<!-- TODO(open-source): there are no tagged releases or release notes yet.
Decide on a versioning scheme before promising upgrade paths. -->

## Never do this against production

- `pnpm db:seed` or `pnpm db:reset` (they wipe or overwrite the workspace data)
- Set `ALLOW_TEST_SIGNIN` or `ALLOW_FAULT_SWITCHES` (they're ignored on Vercel
  deployments, but not on a host where `VERCEL_ENV` is unset)
