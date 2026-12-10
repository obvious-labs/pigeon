# Architecture

Pigeon is one Next.js app in one package. There's no monorepo: its layers are
folders under `src/`, and lint rules (`eslint.config.ts`) hold them apart.
`src/testing/boundaries.test.ts` proves those rules actually fail when broken.

This page explains the shape. [AGENTS.md](../AGENTS.md) has the
copy-this-pattern details.

## Words you'll meet

| Term              | Meaning                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------- |
| **Workspace**     | One company's Pigeon. Stored as an `organization`; every tenant row carries its id.           |
| **Conversation**  | A thread with one customer, from any channel.                                                 |
| **Pigeonhole**    | A queue: Bug, Billing, How-to, Feature request, Urgent, Needs a human, Kind words, Shooed.    |
| **Shooed**        | Spam and cold pitches. Kept out of the main inbox.                                            |
| **Ami**           | The AI. Sorts each message into a pigeonhole with a confidence score and drafts replies.      |
| **Autonomy**      | Per pigeonhole, how far Ami may go: Draft only, Ask first, Send, Never Ami, or No reply.      |
| **Handoff**       | Ami passing a conversation to a person ("Needs a human"), always with a reason.               |
| **Flock**         | Several customers reporting the same problem, grouped and ranked by how many it hurts.       |
| **Hunch**         | Ami suggesting that recent messages form a new flock.                                         |
| **Return flight** | Telling everyone in a flock when the linked fix ships.                                        |
| **Connector**     | A connection to Gmail, Slack, Stripe, Notion, GitHub, or the chat widget.                     |
| **Bird Seed**     | The fictional company in the acceptance criteria, and the seeded demo workspace.              |

## Built on Vercel

Pigeon has no servers of its own. Every moving part is a Vercel product or
comes from the Vercel Marketplace, which is why a self-hosted copy is one
click and runs on the free Hobby plan. [Self-hosting](self-hosting.md) has the
Deploy button.

| Part of Pigeon | Runs on |
| --- | --- |
| The app, the API routes and the webhooks | Next.js on Vercel Functions |
| The database | Neon Postgres, installed from the Vercel Marketplace |
| Migrations | The Vercel build, before the new code goes live |
| Ami's model calls | Vercel AI Gateway, signed in with the project's own OIDC identity or your key |
| Scheduled jobs | Vercel Cron, declared in the repository |
| Trying a change | Vercel preview deployments, one per pull request |

## The layers

![Pigeon's layers and which way imports may point. Four layers in a row, each importing only the one to its right: the edges (src/app and src/features), the domain (src/core), the queries (src/data-access) and the database (src/db). src/core also calls src/integrations, which runs either the real provider APIs or the doubles in src/emulated, picked by mode. src/ui and design/system are presentational and import no layer.](../public/docs-diagrams/layers.svg)
Imports point one way. An arrow is the only direction a layer may reach.

| Folder                 | Holds                                                                                          | May import                     |
| ---------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------ |
| `src/app/`             | Routes, pages, server actions, webhook and cron handlers. Thin.                                | `core` facades, `features`, `ui` |
| `src/features/<area>/` | Components bound to data, plus their server actions                                            | `core`, `ui`                   |
| `src/core/<area>/`     | The domain: services, policies, Zod schemas, and each area's `data.ts` facade                  | `data-access`, `integrations`  |
| `src/data-access/`     | Queries. Where Drizzle queries are written; core may import the schema's tables, but reaches the database only through this layer. | `db`                           |
| `src/db/`              | Schema, migrations runner, client, and the seed                                                | Nothing but types from the layers above |
| `src/integrations/`    | One adapter per provider. The only place a provider SDK or API is called.                      | `emulated` (in `index.ts` only) |
| `src/emulated/`        | Scripted doubles for every provider and for Ami                                                | The integration contracts its doubles implement |
| `src/auth/`            | Better Auth setup, session and workspace helpers                                               | `core`                         |
| `src/emails/`          | Email templates (React Email) and the renderer                                                 | `ui`                           |
| `src/ui/`, `design/system/` | Design-system components, presentational only                                             | `core/shared` only             |
| `src/env.ts`           | The only file that reads `process.env`                                                         | Nothing                        |

The rules that matter most:

- **Logic lives in `core`.** A route parses input, calls one core function, and
  shapes the response. Nothing else.
- **Every query takes `organizationId` and filters on it.** Tenancy is enforced
  by construction in `src/data-access/scoping.ts`, not by remembering.
- **Pages reach data through `src/core/<area>/data.ts`**, never by importing
  `data-access` directly. API routes are the one edge that opens the database
  handle (`getDb()`) themselves.
- **`core` never imports a double.** Which implementation runs is decided in
  each integration's `index.ts`.

## How a message flows

![How a conversation moves through Pigeon, by autonomy setting: it arrives, Ami sorts and drafts, and the pigeonhole's setting decides whether Ami sends alone, a person approves first, or a person sends.](../public/docs-diagrams/conversation-path.svg)
One conversation, three possible lanes. The pigeonhole it is sorted into
decides which lane it takes.

1. **Intake.** A message arrives through one of three doors: the `gmail-sync`
   job reading a connected Gmail account (daily, plus Sync now), the Slack
   events route at `/api/integrations/slack/events`, and the chat widget at
   `/api/widget/*`.

   Each verifies its signature or key, then files the message into a
   conversation in one transaction (`src/core/intake/`, `src/core/conversations/`).
2. **Ami sorts and drafts.** `src/core/ami/arrival.ts` builds the workspace's
   model from its current rules and runs the answer pipeline: sort into a
   pigeonhole with a confidence, and draft if the pigeonhole's autonomy and
   the confidence allow it. If the model fails, the message stays filed as
   "Needs you" and the `ami-catch-up` cron retries later. Intake never fails
   because Ami did.
3. **A person reviews.** The inbox (`src/features/inbox/`) shows the draft.
   Approve, edit, take over, or hand off. Screens stay current by polling a
   revision number (`/api/inbox/revision`).
4. **Send, with an undo window.** An approved draft waits out its undo window,
   then a send sweep dispatches it through the channel it came from. On
   Vercel Hobby the sweep rides the requests that already exist (intake,
   an approval, the composer send: the kicks, `src/core/jobs/kicks.ts`),
   and the daily `ami-catch-up` cron is the safety net.
5. **Flocks.** As new mail arrives, `src/core/flocks/` fingerprints problems
   across customers, joins the message to a flock, and raises hunches. When a
   linked pull request merges, the flock lands on the next intake beat or in
   the daily `flock-landings` job: Pigeon comments once on the linked GitHub
   issue and sends Return flight.

## Before a reply reaches a customer

![Six conditions in a row: sorted with 60% confidence or more; not about prices, contracts or legal; allowed by the pigeonhole's autonomy; any refund up to $200 approved by a person; 10 seconds to undo; sent once, in the customer's own thread.](../public/docs-diagrams/six-conditions.svg)
Six conditions hold before anything Ami wrote reaches a customer.

When one of them fails, Ami steps back and a person takes over:

![A handoff in five steps: Ami steps back and says why, a holding reply names who will answer, a handoff note carries the rule and the facts, a person replies as themselves, and that person marks the conversation done.](../public/docs-diagrams/handoff.svg)
A handoff, from the moment Ami steps back to the moment a person marks the
conversation done.

## Adapter modes

Every third party sits behind an adapter with three modes
(`src/integrations/modes.ts`):

| Mode          | When                                  | Uses                        |
| ------------- | ------------------------------------- | --------------------------- |
| `emulated`    | Local dev (`sandbox`) and tests (`ci`) | The double in `src/emulated/` |
| `development` | Vercel preview deploys                | Real APIs, development keys |
| `production`  | Vercel production                     | Real APIs, production keys  |

Guards on both sides: `src/env.ts` refuses live keys outside production and
test keys inside it, and
`assertNotEmulatedOnDeployed` refuses to serve a double on any deployment.

![Connectors architecture in three tiers. Left: the external services (Gmail, Slack, the chat widget, Stripe, Notion, GitHub). Middle: Pigeon's ingress routes, signed OAuth callbacks and the adapter layer with its environment mode guard. Right: the core that uses them (inbox and conversations, Ami, flocks and Return flight).](../public/docs-diagrams/connectors-architecture.svg)
Every provider is reached through one adapter, and the core never talks to a
provider directly.

See [Adding a connector](guides/adding-a-connector.md) for the pattern in practice.

## Background jobs

Scheduled work is plain HTTP routes under `src/app/api/cron/`, declared in
`scripts/vercel/config.ts` and rendered to `vercel.json` by `pnpm vercel:sync`.
Each route passes through `cronGuard` (a constant-time bearer check that
returns 503 when `CRON_SECRET` is unset) and calls one core function. Every job
is idempotent, because delivery is at-least-once. Every schedule is daily or
slower, which fits the Vercel Hobby plan, and the freshness-sensitive
work rides the intake and approval requests through the kicks
(`src/core/jobs/kicks.ts`) instead of the clock.

| Job                       | Schedule     | Does                                                  |
| ------------------------- | ------------ | ----------------------------------------------------- |
| `ami-dispatch`            | on demand    | Sends approved drafts whose undo window has closed (no schedule; checkers trigger it) |
| `ami-catch-up`            | daily        | Re-runs Ami over messages left unsorted by a failure, and dispatches sends a quiet day left pending |
| `gmail-sync`              | daily        | Pulls new mail from connected Gmail accounts (plus Sync now, on demand) |
| `flock-landings`          | daily        | Safety net for landing flocks whose linked PR merged (landing also rides the intake beat): comments once on the linked issue, sends Return flight |
| `billing-trial-reminders` | daily        | Emails workspaces three days before the trial ends    |
| `billing-retry-expiry`    | daily        | Closes 14-day payment-retry windows                   |
| `billing-monthly-reset`   | monthly      | Resets the monthly conversation count                 |

## Data and migrations

- Schema in `src/db/schema/`, migrations in `drizzle/`, generated by
  `pnpm db:generate`. `pnpm db:check` fails if the two disagree.
- Migrations run during each deploy's build, before the new code goes live, so
  every change is expand-then-contract (see [CONTRIBUTING.md](../CONTRIBUTING.md#database-changes)).
- Tests run against PGlite (Postgres compiled to WebAssembly), one fresh
  database per test file, so there is no shared state and no network.

## Auth

Better Auth with magic links (sent through Resend) and Google sign-in. Server code resolves the caller with `requireWorkspaceContext()`
from `src/auth/workspace.ts`, which returns `{ db, organizationId, userId, member }`.
Role and seat checks are `requireRole()` and `requireWritableSeat()`.

## Frontend

React Server Components by default, with client components only where there is
interaction. Styling comes from the design system's tokens (`design/system/tokens.css`)
through Tailwind CSS 4. The design system was extracted from the prototypes in
`design/prototypes/`. The order of authority for how something should look and
read is: acceptance criteria, then prototypes, then the design system.
