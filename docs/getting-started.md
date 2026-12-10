# Getting started

This guide takes you from a fresh clone to a running Pigeon, signed in to a
demo workspace full of conversations. You won't need an account with any
provider: locally, every third party (Gmail, Slack, Stripe, Notion, GitHub,
email, and the AI model) runs as a scripted double.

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

<http://localhost:3000/api/dev/test-sign-in?email=wren.castellanos%40birdseed.example>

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

**Send yourself a customer email.** Set `EMAIL_INTAKE_WEBHOOK_SECRET` to any
value in `.env.local`, restart, then sign and deliver a message to the intake
webhook exactly as the real provider would:

```bash
pnpm tsx scripts/email/send-inbound.ts --base-url=http://localhost:3000 \
  --from="Nell Abara <nell.abara@fieldnote.example>" --to=support@birdseed.example \
  --subject="Charged twice" --body="I was charged twice this month."
```

**Force a failure.** With `ALLOW_FAULT_SWITCHES=1`, `POST /api/dev/fault` arms
process-wide faults, such as the model being down
(`{"target":"ami","kind":"down"}`) or email sends failing (`{"kind":"down"}`).
`{"reset":true}` clears them. Like test sign-in, this route returns 404 on every
deployment.

**Try the chat widget.** `public/widget-test.html` embeds the widget the way a
customer's site would.

<!-- TODO(open-source): the seeded allow-list (CHAT_WIDGET_SITES in
src/db/seed/data.ts) doesn't include http://localhost:3000, so the widget test
page refuses locally. Add localhost to the seed for sandbox runs, then update
this paragraph. -->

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
