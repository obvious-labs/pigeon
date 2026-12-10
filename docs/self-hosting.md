# Self-hosting

Pigeon is built for Vercel. One click gives you your own copy, with a
database, scheduled jobs and an AI model already wired up, and it runs on
the free Hobby plan. There are no servers to manage and nothing to keep
patched.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fobvious-labs%2Fpigeon&project-name=pigeon&repository-name=pigeon&env=BETTER_AUTH_SECRET%2CRESEND_API_KEY%2CCREDENTIAL_ENCRYPTION_KEYS&envDescription=BETTER_AUTH_SECRET%3A+run+%22openssl+rand+-base64+32%22+in+a+terminal+and+paste+the+result.+RESEND_API_KEY%3A+create+one+at+resend.com%2Fapi-keys.+CREDENTIAL_ENCRYPTION_KEYS%3A+run+echo+%221%3A%24%28openssl+rand+-base64+32%29%22+and+paste+the+result.+Everything+else+%28Google%2C+Slack%2C+GitHub%2C+Notion%2C+Stripe%29+is+optional%3A+add+it+in+Project+Settings+when+you+connect+that+service.&envLink=https%3A%2F%2Ftrypigeon.app%2Fdocs%2Fself-hosting%23environment-variables&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D&demo-title=Pigeon&demo-description=The+open-source+shared+inbox%3A+Ami+sorts+and+drafts%2C+people+approve%2C+and+customers+hear+when+their+fix+ships.&demo-url=https%3A%2F%2Ftrypigeon.app&demo-image=https%3A%2F%2Fraw.githubusercontent.com%2Fobvious-labs%2Fpigeon%2Fmain%2Fpublic%2Fog.png)

## Why Pigeon runs on Vercel

Everything Pigeon needs comes from one Vercel account, so self-hosting is a
deploy, not an operations project.

| Vercel gives you | What Pigeon does with it |
| --- | --- |
| **One-click deploy** | The button clones the repository into your GitHub account, creates the project, and ships it. |
| **Neon Postgres from the Marketplace** | Your database is created for you and its connection string is added to the project. No separate signup. |
| **Migrations in the build** | Every deploy migrates the database before the new code goes live, so the first deploy creates the schema and every later one keeps it current. |
| **AI Gateway** | Ami's model calls go through the gateway. Your project signs in to it with its own identity, so Ami works without an AI key. Add your own key any time. |
| **Cron jobs** | The daily catch-up jobs are declared in the repository and scheduled by Vercel. There is no scheduler to run. |
| **Preview deployments** | Every pull request on your fork gets its own URL, so you can try a change before it reaches customers. |
| **The Hobby plan** | Pigeon is designed to fit it. The frequent work happens when a message arrives, and one daily cron catches up on the rest. No Pro plan required. |

## Deploy in a few minutes

### 1. Gather three values

The deploy flow asks for exactly three values. Everything else can wait until
you connect the service it belongs to.

**`BETTER_AUTH_SECRET`** signs your workspace's sessions. Generate one in
your terminal:

```bash
openssl rand -base64 32
```

**`RESEND_API_KEY`** powers magic-link sign-in and outbound email. Create one
at [resend.com/api-keys](https://resend.com/api-keys). A free Resend account
is enough to start.

**`CREDENTIAL_ENCRYPTION_KEYS`** is the key material for encrypting the
access tokens of the services you connect. Connector reads already decode
encrypted tokens; new writes store plaintext until encryption-on-write is
switched on. The key is required at boot so that cutover needs nothing from
you. Generate one in your terminal and paste the whole line, including the
`1:` at the start:

```bash
echo "1:$(openssl rand -base64 32)"
```

Keep a copy somewhere safe. If this key is lost, every connected service has
to be connected again.

### 2. Press Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fobvious-labs%2Fpigeon&project-name=pigeon&repository-name=pigeon&env=BETTER_AUTH_SECRET%2CRESEND_API_KEY%2CCREDENTIAL_ENCRYPTION_KEYS&envDescription=BETTER_AUTH_SECRET%3A+run+%22openssl+rand+-base64+32%22+in+a+terminal+and+paste+the+result.+RESEND_API_KEY%3A+create+one+at+resend.com%2Fapi-keys.+CREDENTIAL_ENCRYPTION_KEYS%3A+run+echo+%221%3A%24%28openssl+rand+-base64+32%29%22+and+paste+the+result.+Everything+else+%28Google%2C+Slack%2C+GitHub%2C+Notion%2C+Stripe%29+is+optional%3A+add+it+in+Project+Settings+when+you+connect+that+service.&envLink=https%3A%2F%2Ftrypigeon.app%2Fdocs%2Fself-hosting%23environment-variables&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D&demo-title=Pigeon&demo-description=The+open-source+shared+inbox%3A+Ami+sorts+and+drafts%2C+people+approve%2C+and+customers+hear+when+their+fix+ships.&demo-url=https%3A%2F%2Ftrypigeon.app&demo-image=https%3A%2F%2Fraw.githubusercontent.com%2Fobvious-labs%2Fpigeon%2Fmain%2Fpublic%2Fog.png)

Vercel clones Pigeon into your GitHub account, creates a Neon Postgres
database, asks for the three values, and runs the migrations in the build. A
few minutes later your own Pigeon is live on your own Vercel account.

### 3. Sign in

Open your new domain and sign in with a magic link. The first sign-in walks
you through setup and creates your workspace.

### 4. Connect services when you want them

Each connector needs credentials from its provider. Add them to your Vercel
project under Project Settings, Environment Variables, then redeploy.

| To unlock | Create credentials at |
| --- | --- |
| "Continue with Google" and the Gmail connector | Google Cloud console, under APIs & Services, Credentials |
| The Slack connector | [api.slack.com/apps](https://api.slack.com/apps) |
| The GitHub connector, flocks and feedback delivery | Your GitHub settings, under Developer settings, GitHub Apps |
| The Notion connector | [notion.so/my-integrations](https://www.notion.so/my-integrations) |
| Stripe lookups and the billing screens | The Stripe dashboard, under Developers, API keys |

The [environment variables table](#environment-variables) is the full
reference, including what Pigeon does when each one is unset.

## What you need

| Service                      | Used for                                       | Required?                         |
| ---------------------------- | ---------------------------------------------- | --------------------------------- |
| Vercel                       | Hosting, cron jobs, AI Gateway                 | Yes                               |
| Neon Postgres (Marketplace)  | All data                                       | Yes                               |
| Resend                       | Magic-link sign-in, outbound email             | Yes                               |
| Google Cloud OAuth client    | "Continue with Google" and the Gmail connector | Only for Google sign-in and Gmail |
| Vercel AI Gateway key        | Ami's model calls                              | Optional: Ami falls back to Vercel OIDC |
| Slack app                    | Slack connector                                | Only to connect Slack             |
| GitHub App                   | GitHub connector, flocks, feedback delivery    | Only to connect GitHub            |
| Notion integration           | Notion connector (read-only)                   | Only to connect Notion            |
| Stripe                       | Billing facts for Ami and the billing screens  | Only to connect Stripe            |

## Deploying by hand

Prefer to set the project up yourself? These are the steps the Deploy button
runs for you.

1. **Fork the repo** and import it as a Vercel project. `vercel.json` already
   sets the build command, the function timeouts, and the cron schedules.
2. **Add a database.** Install Neon from the Vercel Marketplace, which injects
   `DATABASE_URL` per environment. Migrations run on every deploy, before the
   build, so the first deploy creates the schema.
3. **Set the environment variables** below for Production (and Preview, if
   you use preview deploys). The three **boot** values were entered in the
   deploy flow; add the optionals here in Project Settings as you connect
   each service, using the table below as the reference.
4. **Deploy.** Then register the callbacks and webhooks (next sections).
5. **Sign in** at your domain with a magic link or Google. A first sign-in walks
   the setup that creates a workspace.

The build command, for reference:

```bash
pnpm db:migrate && pnpm build
```

To compare your live project's settings with what the repository expects
(it needs `VERCEL_TOKEN`):

```bash
pnpm vercel:doctor
```

<!-- TODO(open-source): scripts/vercel/expected-settings.ts and the doctor are
written for the maintainers' project. Check they work for a fork, or mark them
maintainers-only. -->

### Environment variables

The deploy flow links here. Two variables are marked **Required**: preview
and production refuse to boot without them. Everything else is optional, and
when a variable is unset the feature it powers switches itself off and says
so. `src/env.ts` is the source of truth, with a comment on every variable.

| Variable | What it is for | Where to get it | If unset |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Added for you.** Postgres connection string (pooled). | Nothing to do: the Deploy button creates the Neon database and Vercel adds this | A local default outside Vercel |
| `BETTER_AUTH_SECRET` | **Required.** Session signing secret. Generate with the command in [Gather three values](#1-gather-three-values). | Run `openssl rand -base64 32` in a terminal | Deployments refuse to boot |
| `RESEND_API_KEY` | **Required.** Outbound email and magic-link sign-in. | [resend.com/api-keys](https://resend.com/api-keys) | Deployments refuse to boot |
| `CREDENTIAL_ENCRYPTION_KEYS` | **Required.** The key material for encrypting stored connector credentials. One or more `id:key` entries separated by commas; the first encrypts, all of them decrypt. Reads decode encrypted tokens; new writes store plaintext until encryption-on-write is switched on, so the key is required now and the cutover needs nothing from you. | Run `echo "1:$(openssl rand -base64 32)"` in a terminal | Deployments refuse to boot |
| `GOOGLE_OAUTH_VERIFIED` | Set to `1` once Google approves OAuth verification of Pigeon's own client. It hides the "unverified app" warning on the hosted Connect Gmail card. Self-hosted forks use their own Google client and never set it. | Nothing to do until Google's verification review lands; then set it in the hosted deployment's environment | The warning shows when the hosted client is in use |
| `AI_GATEWAY_API_KEY` | Ami's model calls through the Vercel AI Gateway. Unset, the gateway call falls back to Vercel OIDC per request. | Vercel dashboard, AI Gateway, API keys | OIDC fallback |
| `AI_GATEWAY_MODEL` | Which model Ami uses. | A model id from the AI Gateway model list | `openai/gpt-4.1-mini` |
| `APP_URL` | Public base URL sign-in links and OAuth redirects are built on. | Your own domain, for example `https://support.example.com` | Derived from your Vercel production domain |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Extra origins the auth server trusts, comma separated (for hosts a deployment serves but code cannot name). | Your own extra domains | None |
| `CRON_SECRET` | Bearer token for `/api/cron/*` and the Sync now action. | Run `openssl rand -base64 32` in a terminal | Unset: every job refuses to run |
| `EMAIL_FROM` | The one sender identity on every outbound email: a bare address or a named sender like `Pigeon <hello@trypigeon.app>`. | An address on a domain you verified in Resend | `Pigeon <hello@trypigeon.app>` |
| `FEEDBACK_ISSUE_REPO` | The `owner/repo` the feedback delivery files GitHub issues on. | The `owner/repo` of a GitHub repository your App can reach | Unset: the GitHub half of the delivery is skipped: the destination is never guessed |
| `GITHUB_APP_CLIENT_ID` | Proves the installing user during GitHub connect. | GitHub, Developer settings, GitHub Apps, your App | Unset: GitHub connect refuses |
| `GITHUB_APP_CLIENT_SECRET` | Pair with the client id above. | Same page, Generate a new client secret | Unset: GitHub connect refuses |
| `GITHUB_APP_ID` | The GitHub App Pigeon acts as. | Same page, App ID | Unset: the GitHub connector is unavailable |
| `GITHUB_APP_SLUG` | The App's slug, for the install URL on the Connectors page. | The last part of your App's public URL | The Connectors page shows no install link |
| `GITHUB_PRIVATE_KEY` | The App's private key (escaped newlines are normalized). | Same page, Generate a private key | The GitHub connector is unavailable |
| `GOOGLE_OAUTH_CLIENT_ID` | Google sign-in and the Gmail connector. | Google Cloud console, APIs & Services, Credentials | Unset: Continue with Google hides, one boot log line |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Pair with the client id above. | Same OAuth client | Unset: same as above |
| `NOTION_OAUTH_CLIENT_ID` | Notion connector OAuth. | [notion.so/my-integrations](https://www.notion.so/my-integrations), a public integration | Unset: Connect Notion is unavailable |
| `NOTION_OAUTH_CLIENT_SECRET` | Pair with the client id above. | Same integration | Unset: same as above |
| `SLACK_CLIENT_ID` | Slack connector OAuth. | [api.slack.com/apps](https://api.slack.com/apps), your app, Basic Information | Unset: Connect Slack is unavailable |
| `SLACK_CLIENT_SECRET` | Pair with the client id above. | Same page | Unset: same as above |
| `SLACK_FEEDBACK_WEBHOOK_URL` | Incoming webhook that posts feedback notes to your team's Slack. | Your Slack app, Incoming Webhooks | Unset: skipped |
| `SLACK_SIGNING_SECRET` | Verifies Slack event callbacks. | Your Slack app, Basic Information | Unset: production refuses the events route |
| `SLACK_SIGNUP_WEBHOOK_URL` | Incoming webhook that posts to your team's Slack when someone signs up. | Your Slack app, Incoming Webhooks | Unset: skipped |
| `STRIPE_SECRET_KEY` | Stripe lookups and the billing screens. | Stripe dashboard, Developers, API keys | Unset: the billing screens refuse |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe webhook deliveries. | Stripe dashboard, Developers, Webhooks, your endpoint | Unset: the route refuses to run |

**Credential guards.** Outside production, Pigeon refuses any key starting
with `sk_live_`, `pk_live_`, or `re_live_`, so a preview deployment can never
act on live customers.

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
| Stripe          | `/api/webhooks/stripe`                     | The Stripe dashboard, under Developers, Webhooks              |

Inbound email needs no webhook: the Gmail sync is the only inbound path.

The Slack app does not have to be assembled by hand: `scripts/slack-app-manifest.json`
is an app manifest Slack's "create app from a manifest" flow accepts, and
`pnpm slack:probe` checks that your events endpoint answers Slack's challenge.
The manifest ships with `trypigeon.app` written into its callback and events
URLs; replace both with your own domain before you create the app.

<!-- TODO(open-source): finish scripts/stripe/setup-webhook.ts (AGENTS.md
principle 8 says webhook plumbing is repo code, never a dashboard click). -->

## Storage

Everything Pigeon keeps lives in your Postgres database, and nothing is stored
outside it. What grows over time: message text, Ami's drafts, the activity
log, and the Notion page titles the changelog surfaces. There is no attachment
storage and no object store. Storage is whatever your
[Neon plan](https://neon.com/pricing) gives you.

## Upgrading

Pull the new version and deploy. Migrations run before the new code, and every
schema change is expand-then-contract, so the running version keeps working
while the migration applies. Read the release notes for anything marked as a
manual step.

<!-- TODO(open-source): there are no tagged releases or release notes yet.
Decide on a versioning scheme before promising upgrade paths. -->

## Never do this against production

Never run either of these against your production database. They wipe or
overwrite the workspace data:

```bash
pnpm db:seed
pnpm db:reset
```

- Never set `ALLOW_TEST_SIGNIN` or `ALLOW_FAULT_SWITCHES` (they're ignored on Vercel
  deployments, but not on a host where `VERCEL_ENV` is unset)
