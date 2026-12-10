# Self-hosting

Self-hosted Pigeon runs on **Vercel with Neon Postgres**, and only there.
The build, the cron jobs, the AI Gateway and the database all come from your
own Vercel account, so there are no servers to run and no scheduler to set up.

## Deploy Pigeon to Vercel in a few minutes

The Deploy with Vercel button is the recommended way to self-host. One click
clones Pigeon into your GitHub account, creates a Neon Postgres database, and
runs the migrations in the build. It asks for the two values below and
nothing else, and a few minutes later your own Pigeon is live on your own
Vercel account, on the free Hobby plan: the frequent work happens when a
message arrives, and one daily catch-up cron keeps everything current.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fobvious-labs%2Fpigeon&project-name=pigeon&env=BETTER_AUTH_SECRET%2CRESEND_API_KEY&envDescription=Only+the+two+values+are+required+to+boot.+Add+optional+keys+%28Google%2C+Slack%2C+Stripe+and+the+rest%29+in+Project+Settings+when+you+connect+each+service.&envLink=%2Fdocs%2Fself-hosting%23environment-variables)

### Before you click: what to gather

The button asks for exactly two values; everything else is added later in
your project's settings, when you connect each service.

1. **`BETTER_AUTH_SECRET`**: generate one in your terminal with
   `openssl rand -base64 32`. It signs your workspace's sessions.
2. **`RESEND_API_KEY`**: from the Resend dashboard, under API keys. It powers
   magic-link sign-in and outbound email.

The other credentials can wait until you want the feature each one unlocks.
When you do, here is where they are issued, and you add them to your Vercel
project's Environment Variables in Project Settings:

- **Google Cloud OAuth client**: the Google Cloud console, under APIs &
  Services → Credentials. Unlocks "Continue with Google" and the Gmail
  connector.
- **Slack app**: [api.slack.com/apps](https://api.slack.com/apps). Unlocks the
  Slack connector.
- **GitHub App**: your GitHub settings, under Developer settings → GitHub
  Apps. Unlocks the GitHub connector, flocks, and feedback delivery.
- **Notion integration**: [notion.so/my-integrations](https://www.notion.so/my-integrations).
  Unlocks the Notion connector.
- **Stripe test keys**: the Stripe dashboard, in test mode. Unlocks the
  billing screens.

The [environment-variables table](#environment-variables) further down this
page is the per-variable reference, including what Pigeon does when each one
is unset.

## What you need

| Service                      | Used for                                       | Required?                         |
| ---------------------------- | ---------------------------------------------- | --------------------------------- |
| Vercel                       | Hosting, cron jobs, AI Gateway                 | Yes                               |
| Neon Postgres (Marketplace)  | All data                                       | Yes                               |
| Resend                       | Magic-link sign-in, outbound email             | Yes                               |
| Google Cloud OAuth client    | "Continue with Google" and the Gmail connector | Yes on deployments                |
| Vercel AI Gateway key        | Ami's model calls                              | Optional: Ami falls back to Vercel OIDC |
| Slack app                    | Slack connector                                | Only to connect Slack             |
| GitHub App                   | GitHub connector, flocks, feedback delivery    | Only to connect GitHub            |
| Notion integration           | Notion connector (read-only)                   | Only to connect Notion            |
| Stripe (test mode)           | Pigeon's own subscription billing              | Only for the billing screens      |

## Deploying to Vercel

1. **Fork the repo** and import it as a Vercel project; the Deploy button
   above does both in one flow. `vercel.json` already sets the build command
   (`pnpm db:migrate && pnpm build`), the function timeouts, and the cron
   schedules.
2. **Add a database.** Install Neon from the Vercel Marketplace, which injects
   `DATABASE_URL` per environment. Migrations run on every deploy, before the
   build, so the first deploy creates the schema.
3. **Set the environment variables** below for Production (and Preview, if
   you use preview deploys). The two **boot** values were entered in the
   deploy flow; add the optionals here in Project Settings as you connect
   each service, using the table below as the reference.
4. **Deploy.** Then register the callbacks and webhooks (next sections).
5. **Sign in** at your domain with a magic link or Google. A first sign-in walks
   the setup that creates a workspace.

`pnpm vercel:doctor` compares the live project's settings with
`scripts/vercel/expected-settings.ts` (it needs `VERCEL_TOKEN`).

<!-- TODO(open-source): scripts/vercel/expected-settings.ts and the doctor are
written for the maintainers' project. Check they work for a fork, or mark them
maintainers-only. -->

### Environment variables

`src/env.ts` is the source of truth: every variable is validated there, with a
comment, one row per variable below. Preview and production refuse to boot
without the two marked **boot**; Google OAuth is optional, and when it is unset
the sign-in screen hides its button and the omission is logged once at startup.
The deploy button's pre-created list is generated by
`deployButtonUrl()` in `src/core/shared/deploy-button.ts` and tested against
this contract, so it cannot drift from it.

| Variable | Required? | What it does | Default |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes (Neon injects it) | Postgres connection string (pooled). Cannot be localhost in production. | `postgres://localhost:5432/pigeon-ci` outside Vercel |
| `BETTER_AUTH_SECRET` | **Boot** (preview and production refuse to boot without it) | Session signing secret. Generate with `openssl rand -base64 32`. | none |
| `RESEND_API_KEY` | **Boot** (preview and production refuse to boot without it) | Outbound email and magic-link sign-in. | none |
| `AI_GATEWAY_API_KEY` | Optional | Ami's model calls through the Vercel AI Gateway. Unset, the gateway call falls back to Vercel OIDC per request. | OIDC fallback |
| `AI_GATEWAY_MODEL` | Optional | Which model Ami uses. | `openai/gpt-4.1-mini` (`DEFAULT_GATEWAY_MODEL` in `src/integrations/ami/gateway.ts`) |
| `APP_URL` | Optional | Public base URL sign-in links and OAuth redirects are built on. | Derived: production prefers `VERCEL_PROJECT_PRODUCTION_URL`, then branch and deployment URLs |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional | Extra origins the auth server trusts, comma separated (for hosts a deployment serves but code cannot name). | None |
| `CRON_SECRET` | Optional | Bearer token for `/api/cron/*` and the Sync now action. | Unset: every job refuses to run |
| `EMAIL_FROM` | Optional | The one sender identity on every outbound email: a bare address or a named sender like `Pigeon <hello@trypigeon.app>`. | `Pigeon <hello@trypigeon.app>` |
| `FEEDBACK_ISSUE_REPO` | Optional | The `owner/repo` the feedback delivery files GitHub issues on. | Unset: the GitHub half of the delivery is skipped, and the destination is never guessed |
| `GITHUB_APP_CLIENT_ID` | Optional | Proves the installing user during GitHub connect (audit finding 3). | Unset: GitHub connect refuses |
| `GITHUB_APP_CLIENT_SECRET` | Optional | Pair with the client id above. | Unset: GitHub connect refuses |
| `GITHUB_APP_ID` | Optional | The GitHub App Pigeon acts as. | Unset: the GitHub connector is unavailable |
| `GITHUB_APP_SLUG` | Optional | The App's slug, for the install URL on the Connectors page (W-56). | none |
| `GITHUB_PRIVATE_KEY` | Optional | The App's private key (escaped newlines are normalized). | none |
| `GOOGLE_OAUTH_CLIENT_ID` | Optional | Google sign-in and the Gmail connector. | Unset: Continue with Google hides, one boot log line |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Optional | Pair with the client id above. | Unset: same as above |
| `GOOGLE_OAUTH_VERIFIED` | Optional | Set to `1` once Google approves OAuth verification of Pigeon's own client. It hides the "unverified app" warning on the hosted Connect Gmail card. Self-hosted forks use their own Google client and never set it. | Unset: the warning shows when the hosted client is in use |
| `NOTION_OAUTH_CLIENT_ID` | Optional | Notion connector OAuth (W-55, decision 0019). | Unset: Connect Notion refuses with the decision 0017 words |
| `NOTION_OAUTH_CLIENT_SECRET` | Optional | Pair with the client id above. | Unset: same as above |
| `SLACK_CLIENT_ID` | Optional | Slack connector OAuth (W-53). | Unset: Connect Slack is unavailable |
| `SLACK_CLIENT_SECRET` | Optional | Pair with the client id above. | Unset: same as above |
| `SLACK_FEEDBACK_WEBHOOK_URL` | Optional | Incoming webhook that posts feedback notes to your team's Slack. | Unset: skipped |
| `SLACK_SIGNING_SECRET` | Optional | Verifies Slack event callbacks (C-11). | Unset: production refuses the events route |
| `SLACK_SIGNUP_WEBHOOK_URL` | Optional | Incoming webhook that posts to your team's Slack when someone signs up. | Unset: skipped |
| `STRIPE_SECRET_KEY` | Optional | Pigeon's own billing. **Test-mode keys only**; `sk_live_` is refused everywhere (decision 0006). | Unset: the billing screens refuse |
| `STRIPE_WEBHOOK_SECRET` | Optional | Verifies Stripe webhook deliveries. | Unset: the route refuses to run |

**Credential guards.** Outside production, Pigeon refuses any key starting
with `sk_live_`, `pk_live_`, or `re_live_`. In production it refuses test keys,
except the Stripe billing key, which is test mode everywhere in v1
(decision 0006).

**Two variables a fork must not set.** `SITE_WIDGET_KEY` switches a production
deployment into hosted mode (the widget launcher and the marketing landing
page), and `NEXT_PUBLIC_REPO_IS_PUBLIC` gates GitHub links and the deploy
button itself. Hosted sets both; your fork sets neither. Local development is
its own environment (`ALLOW_TEST_SIGNIN` and the other dev-only variables are
documented in `.env.example`).

### Callback URLs

Register each connector's callback with the provider against **your** domain
(`<APP_URL>` below is your deployment's base URL):

| Connector | Callback URL | Register it at |
| --- | --- | --- |
| Google sign-in | `<APP_URL>/api/auth/callback/google` | Google Cloud console, your OAuth client's Authorized redirect URIs |
| Gmail connector | `<APP_URL>/api/connectors/gmail/callback` | Google Cloud console, same client |
| Slack connector | `<APP_URL>/api/connectors/slack/callback` | Slack app settings, OAuth & Permissions → Redirect URLs |
| GitHub App | `<APP_URL>/api/connectors/github/callback` | GitHub App settings → Callback URL |
| Notion | `<APP_URL>/api/connectors/notion/callback` | Notion integration settings → Redirect URIs |

### Webhooks

| Provider        | Endpoint                                   | Set up by                                                    |
| --------------- | ------------------------------------------ | ------------------------------------------------------------ |
| Slack           | `/api/integrations/slack/events`           | The Slack app's Event Subscriptions                          |
| Stripe          | `/api/webhooks/stripe`                     | The Stripe dashboard for now. `scripts/stripe/setup-webhook.ts --dry-run` prints the plan, but registration isn't wired up yet |

Inbound email needs no webhook: the Gmail sync is the only inbound path
(decision 0025).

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
