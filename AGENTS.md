# AGENTS.md

Pigeon is a shared inbox for software companies: Ami (the AI) sorts and drafts,
people approve, edit, take over or undo. v1 is defined by `docs/product/acceptance-criteria.md`
(125 criteria) and `design/prototypes/` (the only design input). The repo follows
the user-agentic-nextjs-app skill's conventions and is deliberately **one package**:
layers are folders under `src/`, held apart by lint rules, not workspace walls.

Decisions live in `docs/decisions/` — read the relevant one before
relitigating a choice. Build-wide norms: `docs/build-lessons.md`.

## Commands

| Command                               | What it does / guarantees                                                                                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                          | typecheck + lint + format check + knip + `db:check` + all tests. About 4 minutes on the pinned Node 24 (CI runs the parts in parallel), no network, no secrets. Green means the layers hold, the schema matches migrations, and tests pass. |
| `pnpm test` / `test:unit` / `test:db` | Vitest. `unit` is pure logic; `db` runs on one in-process PGlite per file.                                                                                                                                                                  |
| `pnpm build`                          | `next build` for every route. Needs no secrets (see `src/env.ts`).                                                                                                                                                                          |
| `pnpm db:generate`                    | drizzle-kit generates a SQL migration from `src/db/schema/`. Read the SQL before committing it.                                                                                                                                             |
| `pnpm db:migrate`                     | Applies migrations. Runs inside every Vercel deploy before the build (see `scripts/vercel/config.ts`).                                                                                                                                      |
| `pnpm db:check`                       | Fails when schema and committed migrations disagree.                                                                                                                                                                                        |
| `pnpm vercel:sync`                    | Renders `scripts/vercel/config.ts` → committed `vercel.json`.                                                                                                                                                                               |
| `pnpm vercel:doctor`                  | Read-only drift check: manifest vs `scripts/vercel/config.ts`, live Vercel project vs `scripts/vercel/expected-settings.ts`. Needs `VERCEL_TOKEN` for the live half.                                                                        |

## Principles

1. **One agent, one isolated environment.** Tests and dev never share mutable state; PGlite is per test file.
2. **Trunk first.** One task = one small PR, squash-merged when green. Rebase on main rather than stacking on unmerged branches.
3. **Trunk is always deployable, including the schema.** Expand first, contract later in a separate PR (see Migration rules).
4. **Logic lives in `core`; edges stay thin.** A route parses input, calls one core function, shapes the response.
5. **Unit tests carry the weight; PGlite guards data access; agents verify end to end on a preview.** CI stays small and offline.
6. **CI depends on nothing outside the repo.** No Neon, no Resend, no Stripe, no network. PGlite in process; test doubles for providers.
7. **Every third party sits behind an adapter with a mode** (`src/integrations/`), emulated by default. A startup guard refuses production credentials outside production (`src/env.ts`).
8. **Webhook plumbing is repo code** with setup/teardown scripts and dry-runs — never a dashboard click. (Arrives with the first provider.)
9. **Reuse before you write.** Search the utility index below first; add a line when you add a helper.
10. **The repo teaches the next agent.** Encode patterns in lint rules, then tests, then a line here.

## Where things go

| You are writing                                                                                | It goes in                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------ |
| Routes, pages, server actions, cron and webhook handlers (thin edges)                          | `src/app/`                     |
| Feature components bound to data                                                               | `src/features/<domain>/`       |
| The domain: services, policies, Zod schemas, and the per-area data facades (`data.ts`)         | `src/core/<domain>/`           |
| Queries — Drizzle over `@/db/schema`; every function takes `organizationId` and filters on it  | `src/data-access/`             |
| Layer-neutral pure helpers (import only each other)                                            | `src/core/shared/`             |
| Drizzle schema, migrations, client, seed                                                       | `src/db/`                      |
| Better Auth instance, session and workspace helpers (`requireWorkspaceContext`, `requireRole`) | `src/auth/`                    |
| Outbound email — templates and the renderer                                                    | `src/emails/`                  |
| Provider adapters — the only place a provider SDK may be imported                              | `src/integrations/<provider>/` |
| Emulated adapters — the scripted doubles emulated mode runs                                    | `src/emulated/`                |
| Design-system components, presentational only                                                  | `src/ui/`                      |
| The design system itself, presentational only (import via `@design/*`)                         | `design/system/`               |
| Test harness: PGlite db, factories                                                             | `src/testing/`                 |
| Environment access — **the only file that reads `process.env`**                                | `src/env.ts`                   |

Import aliases: `@/` for `src/`, `@design/*` for `design/system/` (never a deep
relative path). Dependency direction: `app/features → core → data-access → db`,
with `core` also calling `integrations`. Edges reach the data layer only through
the per-area core facades (`src/core/<area>/data.ts`) — never by importing
`@/data-access/*` directly; API route handlers are the one edge that opens the
database handle themselves (`getDb()`), and cron routes have no session at all.
`ui` imports none of the layers — except the
pure helpers in `@/core/shared`. `design/system` imports no app code at all,
and `core` imports no `@/emulated/*` adapter — mode dispatch lives in each
integration's `index.ts`. The lint rules
in `eslint.config.ts` enforce every line of this, and
`src/testing/boundaries.test.ts` proves they bite. If a rule blocks you, the code
is in the wrong folder — do not disable the rule inline.

## Patterns

**A query (data-access).** The only place Drizzle tables are imported. Every
function takes a database handle (`AnyDb` — PGlite in tests and postgres-js in
production satisfy it) plus `organizationId`, and filters on it:

```ts
// src/data-access/conversations.ts
import { conversation } from '@/db/schema';
import { requireScopedRow } from './scoping';

export async function getConversation(db: AnyDb, organizationId: string, id: string) {
  return requireScopedRow(db, conversation, 'Conversation', organizationId, id);
}
```

Every query that returns tenant data takes `organizationId` as a required
parameter and filters on it — scope by construction, never by remembering.
Compose the shared fragments in `scoping.ts` (`scopedById`, `inQueue`, the
draft→conversation and member↔user joins) instead of inlining a private copy.

**A domain service (core).** Receives the database handle and asks data-access
for rows; it never builds a query itself:

```ts
// src/core/conversations/detail.ts
import { getConversation, listMessages } from '@/data-access/inbox';

export async function getConversationDetail(db: AnyDb, organizationId: string, id: string) {
  const row = await getConversation(db, organizationId, id);
  const messages = await listMessages(db, organizationId, id);
  // the domain's words and derivations live here, not in the query
}
```

**An edge (app).** Who → what → one core call → shaped out. Pages and server
components read data through the per-area core facade (`src/core/<area>/data.ts`);
API routes are the one edge that may open the handle with `getDb()`:

```ts
// src/app/api/conversations/route.ts
const input = ListConversations.parse(await req.json()); // 2. what
const rows = await listConversations(getDb(), session.user.organizationId); // 3. core facade
return Response.json(rows); // 4. out
```

**A mutating server action.** Parses its input with Zod and returns the one
envelope, `ActionResult<T>` from `@/core/shared/action-result` (`actionOk` /
`actionFail`). It resolves the workspace with `requireWorkspaceContext()` from
`src/auth/workspace.ts` — the `{ db, organizationId, userId, member }` preamble,
never a hand-rolled session → db → workspace lookup. Routes that need a JSON 401
use `requireWorkspaceContextForApi()`; role and seat gates are `requireRole()`
and `requireWritableSeat()` in the same module.

**A unit test** sits beside the code (`service.ts`, `service.test.ts`).
**A seeded test** ends in `.db.test.ts`, calls `testDb()` from `@/testing`, and
builds rows through factories (see `src/testing/testDb.ts`).

**A migration.** Edit `src/db/schema/`, run `pnpm db:generate`, read the SQL,
commit both. Never edit a pushed migration.

**Adding a provider.** `src/integrations/<provider>/` with one folder exposing
intent (`sendReceipt`), never SDK types, plus an adapter mode from `src/env.ts`.
See `src/integrations/README.md` when it exists; the first provider task sets it up.

**A webhook.** Parse, verify the signature, apply in one transaction with the
event record. Verify on the preview, not in CI.

**A cron job.** A route under `src/app/api/cron/` passes the request through
`cronGuard` (`src/app/api/cron/authorize.ts` — timing-safe bearer comparison,
503 when the secret is unset) and calls one core function; everything is
idempotent (at-least-once delivery). Schedules are declared in
`scripts/vercel/config.ts` and rendered into `vercel.json` by `pnpm vercel:sync`.

**A flag.** Declared once in code with an owner and default off, evaluated on
the server. None are live.

## Testing rules

- Tiers: `unit` (`*.test.ts`, no I/O) and seeded `db` (`*.db.test.ts`, PGlite, migrations applied). CI runs both, offline, via `pnpm check`.
- CI never calls a real model or a real provider; the scripted AI double and the emulated connectors in `src/emulated/` serve them.
- Boundary rules are tested by `src/testing/boundaries.test.ts` — extend it when you add a zone.
- Manual end-to-end verification happens on the deployed preview with the
  agent-browser skill, per decision 0010 (widths 1280/390 px, axe tags
  `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`). CI does not replace the walk.

## Migration rules

- Expand, then contract: add columns nullable or defaulted, backfill, then a
  separate PR sets NOT NULL or drops. Never widen a type in place.
- Migrations run in the deploy's build command (`scripts/vercel/config.ts`), against the
  unpooled URL; the app uses the pooled URL.
- Two agents generating migrations: the migration is a build product until it
  merges. If main gains one while your PR is open, delete yours, rebase,
  regenerate. Never hand-merge migration metadata.

## Trunk-first rules

- Branches live for hours; name them for the task. Rebase on `main` when it moves.
- Squash-merge. Revert first when a merge breaks main; fix forward only when a
  revert cannot work (a migration has run).
- Do not stack branches on other agents' unmerged work.

## Environment matrix

|           | Sandbox                                     | CI                            | Preview                        | Production          |
| --------- | ------------------------------------------- | ----------------------------- | ------------------------------ | ------------------- |
| Database  | Local Postgres via `dev:up` (not yet built) | PGlite in process             | Neon branch `preview/<branch>` | Neon default branch |
| APP_ENV   | `sandbox`                                   | `ci` (forced under VITEST/CI) | `preview`                      | `production`        |
| Providers | Emulated (arrive with F4)                   | Emulated                      | Development keys               | Production keys     |

Derived by `src/env.ts` from `VERCEL_ENV`, the test runner and the sandbox
marker. `.env.example` lists every variable; `.env.local` is never committed.

## Utility index

Every shared helper, one line each. Search here before writing a new one.

- `src/testing/testDb.ts` — `testDb()`: migrated PGlite per test file.
- `src/env.ts` — `getEnv()`: validated env with guards; `parseEnv(raw)` is the pure, testable form.
- `src/integrations/signatures.ts` — `safeEqual(a, b)`: constant-time equality; `verifyTimestampedHmac({ secret, signedContent, providedSignature, encoding, timestamp, maxAgeSeconds, now? })`: the shared replay-window HMAC verify every webhook and signed state uses.
- `src/core/connectors/crypto.ts` — `encryptCredential`, `decryptCredential`, `isEncryptedCredential`, `CredentialDecryptionError`: AES-256-GCM envelope encryption for connector credentials.
- `src/core/connectors/credentials.ts` — `readConnectorCredentials`, `readConnectorAccessToken`, `readConnectedSlackCredentials`, `saveConnectedConnector`, `saveConnectorCredentials`, `saveRefreshedAccessToken`: the single server-side seam for reading and writing connector credentials (ESLint-enforced).
- `src/core/shared/money.ts` — `formatUsd(cents)`: integer cents to "$145.00"; throws on non-integer or negative.
- `src/core/shared/names.ts` — `firstNameOf`, `initialsOf` (up to two, `.filter(Boolean)`), `personDisplayName`, `splitEmailAddress`, `personNameFromLocalPart`.
- `src/core/shared/text.ts` — `capitalize`; the shared email validator: `isValidSupportAddress`, `signInAddressError`, `SUPPORT_ADDRESS_ERROR`.
- `src/core/shared/dates.ts` — UTC calendar primitives: `utcDateKey`, `shiftUtcDays`, `sameUtcDay`.
- `src/core/shared/time.ts` — `DAY_MS`: one day in milliseconds, no magic numbers.
- `src/core/shared/viewer-zone.ts` — `viewerTimeZoneFromHeader`, `isKnownTimeZone`: the viewer's time zone from the request header, validated.
- `src/core/shared/connector-state.ts` — `honestConnectorState`: the one mapping from a connector row to the state a card shows (`connected`, `needs_attention`, `refused`, `not_connected`).
- `src/core/shared/error-words.ts` — `TRY_AGAIN`, `ACTION_FAILED`, `notSentWords`: the beside-the-control failure sentences, one source.
- `src/core/shared/run-action.ts` — `runAction`, `runActionValue`: the one client runner for server actions; an unexpected throw becomes the shared beside-the-control sentence.
- `src/core/shared/safe-path.ts` — `safeNextPath`: validates `?next=` redirect targets, refusing scheme-relative and backslash forms that leave the site.
- `src/core/shared/thread.ts` — `latestOpenCustomerMessage`, `transcriptFromRows`: draft grounding on the newest unanswered customer message (AMI-2) and the full-thread transcript both draft paths build.
- `src/core/shared/handoff.ts` — `HANDOFF_RULE_WORDS`, `handoffReasonFor`: the handoff reasons and the words that go with them.
- `src/core/shared/visitor-identity.ts` — `isSyntheticVisitorEmail`, `realVisitorEmail`: the chat widget's synthetic `@chat.pigeon.invalid` addresses and the real address behind one.
- `src/core/shared/partnership.ts` — `isPartnershipPitch`: the matcher behind the partnerships pigeonhole suggestion.
- `src/core/shared/enums.ts` — the value domains as `as const` tuples (`PLAN_IDS`, `CONNECTOR_KINDS`, the status sets); schema columns `$type` over them and every consumer derives from the tuple.
- `src/core/shared/action-result.ts` — `ActionResult<T>` via `actionOk`/`actionFail`: the one envelope every mutating server action returns.
- `src/core/shared/deploy-button.ts` — `deployButtonUrl()`: the Vercel deploy-button URL (OD-11); its test pins every `env=` key to `src/env.ts`, so the button cannot drift from the env contract.
- `src/data-access/scoping.ts` — `scopedById(table, organizationId, id)` + `requireScopedRow` (`RowNotFoundError`): the org-scoped one-row lookup; `inQueue`, `draftConversationJoin`, `memberUserJoin`: the shared queue predicate and joins.
- `src/data-access/workspace.ts` — `getWorkspaceIdForUser`, `getOrganization`, `getOrganizationOwner`: the one organization lookup.
- `src/auth/session.ts` — `requireAuthSession()` (redirects when signed out), `readAuthSession()` (null), `hasSessionHeaders()`: cookie-presence check.
- `src/auth/workspace.ts` — `requireWorkspaceContext()` → `{ db, organizationId, userId, member }`; `requireWorkspaceContextForApi()` (the 401 variant); `requireRole()`; `requireWritableSeat()`.
- `src/app/api/cron/authorize.ts` — `cronGuard(request)`: timing-safe bearer comparison, fail-closed (503 when unset).
- `src/app/api/widget/shared.ts` — `authorizeWidgetKey` and the shared Zod `parseWidgetBody`: the widget routes' one gate and body parser.
- `src/integrations/deadline.ts` — `raceDeadline`, `fetchWithDeadline`: every external await races a deadline.
- `src/integrations/modes.ts` — `resolveAdapterMode`, `assertNotEmulatedOnDeployed`: mode dispatch and the deployed-environment guard.
- `src/integrations/credentials.ts` / `errors.ts` / `faults.ts` — `assertCredentialsForMode`; `AdapterNotImplementedError`, `CredentialModeError`; `AdapterFaultError`.
- `src/integrations/signed-state.ts` — `buildSignedState` / `verifySignedState`: the signed, expiring OAuth state the connector callbacks round-trip.
- `src/core/connectors/crypto.ts` — `encryptCredential` / `decryptCredential` / `isEncryptedCredential` (AES-256-GCM, version tag `pgn1`): the shared cipher for stored connector credentials; route reads and writes through `src/core/connectors/credentials.ts`, whose `ENCRYPT_ON_WRITE` flag is the single switch for encrypting new tokens.
- `src/core/jobs/kicks.ts` — `runSendKick`, `runIntakeKicks`: ride the freshness-sensitive sweeps (send dispatch, flock landings) onto the requests that already exist; the daily crons are their safety net.
- `src/emails/render.ts` — `renderEmail(template)`: a JSX template to its sendable form.
- `src/core/conversations/format.ts` — message and row time formatters (`formatMessageTime`, `formatRowTime`, `formatMonthDay`, `formatSnoozedUntil`) that answer to an explicit `timeZone` (default `'UTC'` keeps the demo's deterministic clock), `displayCustomerName`, `channelLabel`.
- `src/core/feedback/when.ts` — `formatWhen`: the feedback page's relative times.
- `src/core/setup/naming.ts` — `workspaceNameForEmail` (the W-5 naming rule), `isPersonalEmailDomain`, `slugifyWorkspaceName`.
- `src/core/billing/dates.ts` — `nextMonthlyPeriodEnd`: the UTC calendar-month billing period.
- `src/testing/factories.ts` — `buildUser`, `buildOrganization`, `buildConversation`, …: the row factories tests and the seed share.
- `src/emulated/fault-gate.ts` — `createFaultGate(provider)`: the checker's fault switches.

## Live flags

None.

## Decisions log

Dated one-liners for departures from the skill's defaults; full records in
`docs/decisions/`.

- 2026-12-08 — TypeScript pinned at 6.0.3 (not 7.x): typescript-eslint 8.75.0's peer range excludes 7.
- 2026-12-08 — Node pinned at 24.x LTS (Active LTS as of 2026-12; 22.x is in maintenance).
- 2026-12-08 — `scripts/vercel/config.ts` renders to committed `vercel.json` via `pnpm vercel:sync` (Vercel reads the JSON manifest, and now also parses a root `vercel.ts` natively, so the TS source must not sit at the root); the doctor checks both halves.
- 2026-12-08 — Storybook, `dev:up`/`dev:down`/`dev:sweep`, auth wiring and the integrations harness are deliberately not in the scaffold; they arrive with the packages that need them (design system, F4/T2). This keeps F1 to the package its brief lists.
- 2026-12-08 — `pnpm check` runs its six parts sequentially (no run-all dependency); on the pinned Node 24 it takes about 4 minutes wall clock (corrected 2026-12-09 by the P13 measurement; CI runs the parts in parallel).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
