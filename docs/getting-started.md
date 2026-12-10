# Getting started

There are two ways to start. The fastest is your own live Pigeon on Vercel:
one click, three values, a few minutes, and it runs on the free Hobby plan.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fobvious-labs%2Fpigeon&project-name=pigeon&repository-name=pigeon&env=BETTER_AUTH_SECRET%2CRESEND_API_KEY%2CCREDENTIAL_ENCRYPTION_KEYS&envDescription=BETTER_AUTH_SECRET%3A+run+%22openssl+rand+-base64+32%22+in+a+terminal+and+paste+the+result.+RESEND_API_KEY%3A+create+one+at+resend.com%2Fapi-keys.+CREDENTIAL_ENCRYPTION_KEYS%3A+run+echo+%221%3A%24%28openssl+rand+-base64+32%29%22+and+paste+the+result.+Everything+else+%28Google%2C+Slack%2C+GitHub%2C+Notion%2C+Stripe%29+is+optional%3A+add+it+in+Project+Settings+when+you+connect+that+service.&envLink=https%3A%2F%2Ftrypigeon.app%2Fdocs%2Fself-hosting%23environment-variables&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D&demo-title=Pigeon&demo-description=The+open-source+shared+inbox%3A+Ami+sorts+and+drafts%2C+people+approve%2C+and+customers+hear+when+their+fix+ships.&demo-url=https%3A%2F%2Ftrypigeon.app&demo-image=https%3A%2F%2Fraw.githubusercontent.com%2Fobvious-labs%2Fpigeon%2Fmain%2Fpublic%2Fog.png)

[Self-hosting](self-hosting.md) walks through the three values the button asks
for and what to connect afterwards.

## Or run it locally

The rest of this guide takes you from a fresh clone to a running Pigeon,
signed in to a demo workspace full of conversations. You won't need an
account with any provider: locally, every third party (Gmail, Slack, Stripe,
Notion, GitHub, email, and the AI model) runs as a scripted double.

<!-- TODO(open-source): replace the manual database step with `pnpm dev:up`
(a Neon development branch plus `vercel env pull`) once it exists. -->

## 1. Prerequisites

| Tool     | Version | Notes                                                        |
| -------- | ------- | ------------------------------------------------------------ |
| Node.js  | 24.x    | Pinned in `.nvmrc`; `nvm use` picks it up.                   |
| pnpm     | 10.x    | `corepack enable` installs the version in `package.json`.    |
| Postgres | 17      | A Neon development branch, or any local Postgres for development. Never production. |

The simplest database is a **Neon development branch** from your Vercel
project's Neon integration: copy its connection string into `DATABASE_URL`
below. Any local Postgres 17 also works for development. Deployments always
run on Vercel with Neon ([Self-hosting](self-hosting.md)).

## 2. Install and configure

```bash
pnpm install
cp .env.example .env.local
```

In `.env.local`, set two values:

```bash
DATABASE_URL=postgres://postgres:pigeon@localhost:5432/pigeon   # match your database
ALLOW_TEST_SIGNIN=1
```

Everything else in `.env.example` is optional locally. `src/env.ts` is the only
file that reads environment variables, and its comments explain each one.

## 3. Load the demo workspace

```bash
pnpm db:seed
```

This applies every migration, then writes **Bird Seed**, the demo company the
acceptance criteria are written around:

- 5 team members, 8 pigeonholes, and all 6 connectors connected
- 210 conversations, with 61 open in the inbox
- 6 Ami drafts waiting for review, and 3 conversations that need a person
- 5 flocks (3 in the air, 2 landed) and 201 customers
- the Flock plan with three paid invoices

Dates are fixed to December 8, 2026, so every run produces the same workspace.
To put it back to that exact state at any time:

```bash
pnpm db:reset   # wipes every table, migrates, and seeds again
```

## 4. Run the app and sign in

```bash
pnpm dev
```

Sign-in normally sends a magic link by email. Locally, the test sign-in route
skips the inbox and signs you straight in as any address:

```text
http://localhost:3000/api/dev/test-sign-in?email=wren.castellanos%40birdseed.example
```

The seeded team, from the acceptance criteria:

| Person             | Email                                 | Role                           |
| ------------------ | ------------------------------------- | ------------------------------ |
| Wren Castellanos   | `wren.castellanos@birdseed.example`   | Head of customers, owns the workspace |
| Marisol Achterberg | `marisol.achterberg@birdseed.example` | CEO                            |
| Ingrid Halvorsen   | `ingrid.halvorsen@birdseed.example`   | CTO                            |
| Kwame Oyelaran     | `kwame.oyelaran@birdseed.example`     | Founding engineer              |
| Teo Banks          | `teo.banks@birdseed.example`          | Founding designer              |

Any other address signs in as a new person and walks the first-run setup,
which creates a fresh workspace.

The route only exists when `ALLOW_TEST_SIGNIN=1` **and** the app is not
running on a Vercel deployment. On every preview and production deploy it
returns 404, whatever the flag says.

## 5. Find your way around

| Path                     | What's there                                                   |
| ------------------------ | -------------------------------------------------------------- |
| `/`                      | The public website (home, changelog, privacy, terms)          |
| `/inbox/…`               | The inbox, queues, and conversations                           |
| `/ami`                   | Ami's drafts and activity                                      |
| `/flocks`                | Grouped problems, linked issues, and Return flight             |
| `/connectors`            | Gmail, Slack, Stripe, Notion, GitHub, and the chat widget      |
| `/pigeonhole-settings`   | What Ami may do on its own, per pigeonhole                     |
| `/team`, `/billing`, `/settings`, `/feedback` | Workspace administration                   |
| `/widget`                | The chat widget's own page, loaded by `public/widget.js`       |

`acceptance-criteria.md` describes every screen in the order a person meets
it, and `design/prototypes/*.html` are clickable versions you can open
straight in a browser.

## How "emulated" works

Pigeon picks an **adapter mode** from the environment (`src/integrations/modes.ts`):

| Where it runs                    | APP_ENV      | Providers                  |
| -------------------------------- | ------------ | -------------------------- |
| Your machine (`pnpm dev`)        | `sandbox`    | Emulated doubles           |
| Tests and CI                     | `ci`         | Emulated doubles           |
| Vercel preview deploys           | `preview`    | Real, with development keys |
| Vercel production                | `production` | Real, with production keys |

In emulated mode, Ami is a scripted double rather than a real model, so
locally its sorting and drafts are canned. The doubles live in `src/emulated/`;
[its README](../src/emulated/README.md) explains each one. Sent emails are
recorded in an in-memory outbox and logged, never delivered.

## Useful extras

**Run a background job by hand.** Scheduled jobs (Ami dispatch, Gmail sync,
flock landings, billing) are plain routes under `/api/cron/`. Set
`CRON_SECRET` in `.env.local`, restart, then:

```bash
curl -X GET http://localhost:3000/api/cron/ami-dispatch -H "Authorization: Bearer $CRON_SECRET"
```

**Force a failure.** On your machine (`ALLOW_FAULT_SWITCHES=1` in
`.env.local`) or on a preview deploy (`ALLOW_PREVIEW_FAULT_SWITCHES=1` set as
a Vercel environment variable for preview only), `POST /api/dev/fault` arms
process-wide faults, such as the model being down
(`{"target":"ami","kind":"down"}`) or email sends failing (`{"kind":"down"}`).
`{"reset":true}` clears them. Production never serves this route: both `POST`
and `GET` return 404 there regardless of any setting.

**Revoke a stored credential (checkers, not a real revocation).** On the same
armed environments, corrupt one workspace's stored connector key so the real
decryption-failure path marks it needs-attention; the same machinery a genuinely
revoked key trips:

```bash
curl -X POST https://<your-deployment>/api/dev/fault \
  -H "content-type: application/json" \
  -d '{"target":"credential","connector":"stripe","organizationId":"<workspace id>"}'
```

Only the named workspace's named connector row is touched (a preview shares
the production database; aim carefully). The connector's card flips to
"Needs attention" with the standard revoked-access words; the switch is not
undoable in place. **Recovery: connect again on that card** with the
workspace's test key, which rewrites the stored credential. The workspace id
is the `organization` id: find it in the database or in the sign-in
session's workspace context, not from the request of another workspace.

**Try the chat widget.** `public/widget-test.html` embeds the widget the way a
customer's site would. The seeded allow-list (`CHAT_WIDGET_SITES` in
`src/db/seed/data.ts`) includes `http://localhost:3000`, so the page works
against a local dev server out of the box.

## Everyday commands

| Command          | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `pnpm dev`       | Next.js dev server                                                   |
| `pnpm check`     | Everything CI checks: types, lint, format, knip, schema, all tests   |
| `pnpm test:unit` | Pure-logic tests                                                     |
| `pnpm test:db`   | Database tests, each file on its own in-process PGlite               |
| `pnpm format`    | Prettier, writing changes                                            |
| `pnpm db:generate` | Generate a migration from `src/db/schema/` (read the SQL!)         |
| `pnpm db:migrate`  | Apply migrations to `DATABASE_URL`                                 |
| `pnpm db:seed` / `pnpm db:reset` | Load or restore the Bird Seed demo                   |

Tests don't need your Postgres at all: they run on PGlite in memory, with no
network and no secrets.

## Troubleshooting

- **`EnvError: Live credential … is set while APP_ENV is sandbox`.** A key
  starting with `sk_live_`, `pk_live_`, or `re_live_` is in your environment.
  Pigeon refuses live credentials outside production; use test keys or none.
- **Test sign-in returns 404.** Check that `ALLOW_TEST_SIGNIN=1` is in
  `.env.local`, that you restarted `pnpm dev`, and that `VERCEL_ENV` isn't set
  in your shell.
- **A cron route returns 503.** `CRON_SECRET` is unset. The routes refuse to
  run rather than run unauthenticated.
- **The inbox counts don't match the criteria.** Run `pnpm db:reset`. Some
  "today" counts read 0 on any date other than December 8, 2026, because the
  seed's dates are fixed.

## Next

- [Architecture](architecture.md): how the code is laid out.
- [Contributing](../CONTRIBUTING.md): from a change to a merged PR.
