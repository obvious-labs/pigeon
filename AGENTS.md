# AGENTS.md

Pigeon is a shared inbox for software companies: Ami (the AI) sorts and drafts,
people approve, edit, take over or undo. v1 is defined by `acceptance-criteria.md`
(125 criteria) and `design/prototypes/` (the only design input). The repo follows
the user-agentic-nextjs-app skill's conventions and is deliberately **one package**:
layers are folders under `src/`, held apart by lint rules, not workspace walls.

Decisions live in `docs/decisions/0001-0010` — read them before relitigating a
choice. Build-wide norms: `docs/BUILD-NOTES.md`. Team norms (who checks, stop
rules, honest status) come from the build's greenfield-team-norms skill.

## Commands

| Command                               | What it does / guarantees                                                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                          | typecheck + lint + format check + knip + `db:check` + all tests. Runs in ~20 s, no network, no secrets. Green means the layers hold, the schema matches migrations, and tests pass. |
| `pnpm test` / `test:unit` / `test:db` | Vitest. `unit` is pure logic; `db` runs on one in-process PGlite per file.                                                                                                          |
| `pnpm build`                          | `next build` for every route. Needs no secrets (see `src/env.ts`).                                                                                                                  |
| `pnpm db:generate`                    | drizzle-kit generates a SQL migration from `src/db/schema/`. Read the SQL before committing it.                                                                                     |
| `pnpm db:migrate`                     | Applies migrations. Runs inside every Vercel deploy before the build (see `scripts/vercel/config.ts`).                                                                              |
| `pnpm db:check`                       | Fails when schema and committed migrations disagree.                                                                                                                                |
| `pnpm vercel:sync`                    | Renders `scripts/vercel/config.ts` → committed `vercel.json`.                                                                                                                       |
| `pnpm vercel:doctor`                  | Read-only drift check: manifest vs `scripts/vercel/config.ts`, live Vercel project vs `scripts/vercel/expected-settings.ts`. Needs `VERCEL_TOKEN` for the live half.                |
| `pnpm dev`                            | Plain `next dev` with no database; only the placeholder page renders. A full `dev:up` (private Postgres, emulators) arrives with the first package that needs one.                  |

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

| You are writing                                                         | It goes in                     |
| ----------------------------------------------------------------------- | ------------------------------ |
| Routes, pages, server actions, webhook handlers (thin edges)            | `src/app/`                     |
| Feature components bound to data                                        | `src/features/<domain>/`       |
| The domain: services, policies, Zod schemas, queries                    | `src/core/<domain>/`           |
| Layer-neutral pure helpers (import only each other)                     | `src/core/shared/`             |
| Background jobs and workflow steps (thin, each calls one core function) | `src/workflows/`               |
| Drizzle schema, migrations, client, seed                                | `src/db/`                      |
| Better Auth instance, session helpers (later package)                   | `src/auth/`                    |
| Provider adapters — the only place a provider SDK may be imported       | `src/integrations/<provider>/` |
| Emulated adapters — the scripted doubles emulated mode runs             | `src/emulated/`                |
| Design-system components, presentational only                           | `src/ui/`                      |
| The design system itself, presentational only (import via `@design/*`)  | `design/system/`               |
| Test harness: PGlite db, factories                                      | `src/testing/`                 |
| Environment access — **the only file that reads `process.env`**         | `src/env.ts`                   |

Import aliases: `@/` for `src/`, `@design/*` for `design/system/` (never a deep
relative path). Dependency direction: `app/features/workflows → core → db`,
with `core` also calling `integrations`. `ui` imports none of them — except the
pure helpers in `@/core/shared`. `design/system` imports no app code at all,
and `core` imports no `@/emulated/*` adapter — mode dispatch lives in each
integration's `index.ts`. The lint rules
in `eslint.config.ts` enforce every line of this, and
`src/testing/boundaries.test.ts` proves they bite. If a rule blocks you, the code
is in the wrong folder — do not disable the rule inline.

## Patterns

**A domain service (core).** Receives a database handle and the acting user as
arguments; imports tables from `@/db/schema` and nothing else from `db`:

```ts
// src/core/conversations/service.ts
import { eq } from 'drizzle-orm';
import { conversations } from '@/db/schema/conversations';

export async function listConversations(db: PigeonDb, organizationId: string) {
  return db.select().from(conversations).where(eq(conversations.organizationId, organizationId));
}
```

Every query that returns tenant data takes `organizationId` as a required
parameter and filters on it — scope by construction, never by remembering.

**An edge (app).** Who → what → one core call → shaped out:

```ts
// src/app/api/conversations/route.ts
const input = ListConversations.parse(await req.json()); // 2. what
const rows = await listConversations(getDb(), session.user.organizationId); // 3. core
return Response.json(rows); // 4. out
```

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

**A background job.** The scheduled route checks its secret and calls one core
function; everything is idempotent (at-least-once delivery). Recipes for manual
triggers land with the F6 package.

**A flag.** Declared once in code with an owner and default off, evaluated on
the server. None are live.

## Testing rules

- Tiers: `unit` (`*.test.ts`, no I/O) and seeded `db` (`*.db.test.ts`, PGlite, migrations applied). CI runs both, offline, via `pnpm check`.
- CI never calls a real model or a real provider; the scripted AI double and emulated connectors arrive with the F4 package.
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
- `src/core/shared/money.ts` — `formatUsd(cents)`: integer cents to "$145.00"; throws on non-integer or negative.
- `src/core/shared/names.ts` — `firstNameOf`, `initialsOf` (up to two, `.filter(Boolean)`), `personDisplayName`, `splitEmailAddress`, `personNameFromLocalPart`.
- `src/core/shared/text.ts` — `capitalize`; the shared email validator: `isValidSupportAddress`, `signInAddressError`, `SUPPORT_ADDRESS_ERROR`.
- `src/core/shared/dates.ts` — UTC calendar primitives: `utcDateKey`, `shiftUtcDays`, `sameUtcDay`.
- `src/core/shared/time.ts` — `DAY_MS`: one day in milliseconds, no magic numbers.

## Installed companion skills (2026-12-08)

`.claude/skills/` holds the vendored skills (installed via `npx skills add`,
recorded in `skills-lock.json`): the **vercel/vercel-plugin** set (workflow,
queues, vercel-functions, vercel-schedules, ai-sdk, ai-gateway, flags-sdk,
vercel-flags, vercel-storage, vercel-sandbox, env-vars, vercel-cli,
deployments-cicd, access-protected-vercel-deployment, verification, …), the
**vercel/next.js** set (next-dev-loop, next-cache-components-*, …), and
**vercel-labs/agent-skills** + **vercel-labs/agent-browser** (vercel-react-best-practices,
vercel-composition-patterns, web-design-guidelines, agent-browser).

Precedence rule: these skills win on tool API detail; this file and the skill's
own principles win on repo structure and policy. Load the matching skill when
you write code against that tool.

## Live flags

None.

## Decisions log

Dated one-liners for departures from the skill's defaults; full records in
`docs/decisions/`.

- 2026-12-08 — TypeScript pinned at 6.0.3 (not 7.x): typescript-eslint 8.75.0's peer range excludes 7.
- 2026-12-08 — Node pinned at 24.x LTS (Active LTS as of 2026-12; 22.x is in maintenance).
- 2026-12-08 — `scripts/vercel/config.ts` renders to committed `vercel.json` via `pnpm vercel:sync` (Vercel reads the JSON manifest, and now also parses a root `vercel.ts` natively, so the TS source must not sit at the root); the doctor checks both halves.
- 2026-12-08 — Storybook, `dev:up`/`dev:down`/`dev:sweep`, auth wiring and the integrations harness are deliberately not in the scaffold; they arrive with the packages that need them (design system, F4/T2). This keeps F1 to the package its brief lists.
- 2026-12-08 — `pnpm check` runs its six parts sequentially (no run-all dependency); it stays under 2 minutes by a wide margin.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
