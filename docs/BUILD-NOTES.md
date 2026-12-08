# Pigeon v1 build notes

Decisions live in `docs/decisions/` (one record per area; the spec links there, it does not repeat them). Read the records before you start work; add what you learn below in the same pull request as your work.

## Learned

- Greenfield on 2026-12-08: single initial commit, no tooling. The scaffold package sets the stack (decisions 0001-0002) and the repo's `AGENTS.md`.
- All eleven prototypes share a byte-identical `:root` token block (md5 6dc42c95, 114 tokens); extract the design system from `answer.html` first (see `design/system/EXTRACTION-PLAN.md` on `feat/design-system`).
- Design-system `compare` refs: the reference screenshots for viewport-sized samples (screens, layouts, fixed overlays) include the prototypes' state-switcher notice and sometimes an unapplied state, so they read as false diffs; story renders are correct (details in `design/system/DECISIONS.md`, 2026-12-08). Component-level samples match cleanly — trust component `compare`, verify screens by eye.
- Storybook: run it from the production build (`storybook build`), not the dev server — the dev server dies of V8 heap exhaustion while transforming the 197-story module graph on this sandbox. The preview config is a plain default export (`@storybook/react-vite/node` exports `defineMain` but not `definePreview`). The production build itself needs `NODE_OPTIONS=--max-old-space-size=6144` here, and dies even at 4 GB if the `next dev` server is running at the same time — stop it first.
- Copy rules verified clean on 2026-12-08: zero em dashes and zero banned words ("ticket", "tag", "label", "chatbot", "AI assistant", "undefined") in visible text across all prototypes. The prototypes embed the ban list themselves; grep hits on those arrays are not violations.
- Q-6's demo numbers are load-bearing everywhere (Inbox 61, pigeonhole counts, W-41's daily numbers, invoice dates). Change nothing in the seed without checking every count it feeds.
- The activity log (W-42) is append-only with who and what; treat any UPDATE/DELETE on it as a defect.
- Verification mechanisms (test sign-in, clock override, fault switches) are off-production only, with stated boundaries the deploy-parity check proves (decision 0010).

### Learned by the scaffold package (F1, 2026-12-08)

- Toolchain pins: Node 24.x (Active LTS; 22 is in maintenance), pnpm 10.34.9, TypeScript 6.0.3 — 7.x is real but typescript-eslint 8.75.0's peer range excludes it — Next 16.5.1, drizzle-orm 0.45.4, drizzle-kit 0.31.11, vitest 5.1.2, @electric-sql/pglite 0.6.2, Tailwind 4.3.5.
- pnpm 10 blocks postinstall scripts by default; `esbuild` is whitelisted in `package.json` → `pnpm.onlyBuiltDependencies`. When a dependency ships a build script and fails oddly at runtime, this is why — add it there deliberately.
- ESLint 10's `no-restricted-imports` schema uses `{ group: [pattern], message }` objects, not the old `{ name }` form. The boundary rules live in `eslint.config.ts`; `src/testing/boundaries.test.ts` proves each zone's verdict.
- `design/prototypes/`, `docs/`, and `acceptance-criteria.md` are in `.prettierignore`. An early `pnpm format` reformatted the prototypes before the ignore landed; they were restored. Never remove those ignore entries — spec sources are read verbatim.
- For the data-model package: `src/db/schema/schema.ts` (`schema_probe` table) and its migration `drizzle/0000_*` exist only to prove the generate → migrate → check loop. Replace the table, regenerate the migration, and keep `pnpm db:check` green. Factories belong in `src/testing/` so tests and the future seed share them (see AGENTS.md "Where things go").
- knip auto-detects the Next.js plugin, so `src/app` entries are redundant in `knip.json`. Deliberate exceptions go in its `ignore` list (`src/db/index.ts` is one — nothing imports `getDb()` until the first feature lands).
- Vercel CLI rejects the repo's dual config ("Multiple config files found: vercel.json, vercel.ts"): the git integration consumes the generated `vercel.json`, so only `vercel deploy` needs it moved aside temporarily. `pnpm vercel:doctor` needs both in place; it passes with no drift against the live project (2026-12-08).
- Vercel now parses a root `vercel.ts` as a native config file, so a committed one collides with `vercel.json` ("Multiple configuration files found"); the manifest source lives at `scripts/vercel/config.ts`, rendered by `pnpm vercel:sync` (2026-12-08).
- Git deploy delivery on the `pigeon` project works (re-enabled via API; ignore step cleared), but preview deployments failed twice with `Resource provisioning failed` before any build log — signature: `readyState: ERROR`, zero build events, `buildingAt` null. The Neon marketplace integration is installed and its DATABASE_* variables target preview+production, so the failure is on the Neon side (branch provisioning), not in repo code. Needs a person's look at the project's Storage/integration page.
- GitHub Actions never registered a workflow on this repo (zero runs, zero workflows listed) even though `ci.yml` was pushed on every commit and Actions is enabled at repo level. The workspace tokens cannot read or write the Actions API to diagnose (integration scope / PAT without `actions`). Expected to resolve once the workflow lands on `main`; until then treat any "mergeable CLEAN" as not green — the check never ran.
- The Mac's `gh` is not logged in (no hosts); the repo-sandbox `gh` integration token CAN read Actions runs/workflows (returns counts, not 403) — use it for run polling.

### Learned by the website package (T1, 2026-12-08)

- Design-system components consumed by the site, and the website-specific variants the library on main does not own: the site composes `buttonClass` (primary/secondary) for link-buttons, `Avatar`, `Brand`, `chipClass` (solid/neutral/green) — and adds prototype-only classes for what main lacks: `pg-btn--light` and `--xl` (on-ink actions), `pg-card--site` / `pg-card--ink` (site card radii and padding), `pg-tile` / `pg-tile-icon` (connector rows), `pg-seg` (autonomy switches), and the chip modifiers `--site`, `--outline`, `--new`. When the library gains these, the site should switch to the library's exports.
- CSS bundle order is not guaranteed: the library's `.pg-chip` default can load after `(site)/site.css`, so site chip modifiers are written with doubled specificity (`.pg-chip.pg-chip--new`) to win regardless of order. Same pattern applies to any future site override of a library base class.
- The design-system assets (mascot SVG, connector JPGs) are byte-identical to the prototype's embedded base64 art; the site serves copies under `public/site/`. If the design system changes the art, re-copy.
- Route resolution gotchas from Next 16 App Router: unknown top-level paths resolve against `src/app/not-found.tsx`, not a route group's `not-found.tsx` (the group's file was removed; the root one renders the shared `NotFoundScreen`). And an `src/app/page.tsx` placeholder wins `/` over a route group's page with a confusingly low-key error — the F1 placeholder's deletion was part of this package.
- The signed-in variants (header/footer/pricing read "Open Pigeon") are gated on a `session.ts` helper that currently always reports signed out; re-verify visually once Better Auth is wired into the site group.

### Learned by the data-model package (F2, 2026-12-08)

- The repo sandbox's system Node is 20.20.2 but the engines pin is Node 24 (Vitest 5's error reporter needs `Map.groupBy`, which Node 20 lacks — failures surface as a reporter `TypeError` that masks the real assertion errors). Fix: a user-local Node 24 at `~/node24` (`PATH=~/node24/bin:$PATH pnpm ...`). The reporter crash itself is the tell, not a test bug.
- Ids are generated app-side across the whole schema (plain `text('id').primaryKey()`, no `$defaultFn`), matching Better Auth's convention. Data-access functions that insert therefore generate the uuid themselves and should `Omit<..., 'id'>` their input; a returning row can still be undefined under `noUncheckedIndexedAccess`, so guard and throw a named error.
- Every data-access function takes `organizationId` and filters on it — scope by construction (W-63). The cross-workspace test seeds two orgs sharing one pigeonhole id to prove the filter, not trust it.
- Factory spreads over `Partial<T>` widen required keys to optional and fail the typecheck; one local `withOverrides<T>(base: Partial<T>, overrides: Partial<T>): T` helper keeps the cast to a single documented place in `src/testing/factories.ts`.
- knip fails the check gate on an unused barrel and unused factories — add exports only when a caller exists. The data-access barrel returns when the core layer imports it.
- The migration was regenerated as a single `0000` (30 tables, sent-draft partial unique index) rather than layered on the scaffold probe's migration; `pnpm db:check` and the PGlite migrate smoke test both prove schema/migration agreement.

### Learned by the Bird Seed package (F6, 2026-12-08)

- Seed order matters: `flock_member` rows must land after the `flock` rows they reference; the inbox batch insert would violate the foreign key. Every child insert sits with its parent table in `src/db/seed/seedWorkspace.ts`.
- Reset identity is what makes the reset a checker mechanism: `truncateAll` derives the table list from `pg_tables` at run time, so a schema change never leaves a wiped-but-not-truncated table behind.
- The three How-to fill rows are builder output, not prototype copy (the roster leaves How-to three short of W-12's 23); they say so in a comment. If a prototype revision names those people, replace the fill.
- Vitest 5's default reporter crashes on Node 20 (`Map.groupBy`), masking assertion failures; run tests with `PATH=~/node24/bin:$PATH` or read failures through `--reporter=json --outputFile=...`.
- `noUncheckedIndexedAccess` is on: seed lookups go through `lookup`/`pickEvery` helpers that fail loudly instead of seeding `undefined` rows.

### Learned by the feedback package (T10, 2026-12-08)

- The feedback notes live in `src/db/schema/connectors.ts` (with the widget tables), not in an inbox or flocks file; import through the `@/db/schema` barrel (`src/db/schema.ts` shadows the `schema/` directory), whose exports other files share.
- The prototype's note authors include Teo Banks, so the seed's five-person TEAM covers them; the three drawn notes are seeded with pinned timestamps (Dec 8, Dec 3, Nov 26) so the drawn times render exactly.
- Statuses are the makers' out-of-band answer: the feedback module reads and creates notes and has no update path at all.
- The "updates by itself" half of W-81 is a 30-second `router.refresh()` poll in `FeedbackRefresher`; the page is a plain server component, so no socket is needed.
- Client dialogs must not import server actions directly (features importing app breaks the boundary); the page passes the server action down as a prop, and the empty-note field error flows from `core/feedback/copy.ts` so client and server share the exact words (Q-4).
- Copy is drawn exactly from the prototype states: head "Checked a moment ago. It updates by itself.", empty state "No feedback yet." / "Say what should be different and it shows up here.", times "just now" / "today at 9:40" / "yesterday at 18:05" / "Dec 3" (hours unpadded, UTC).

### Learned by the patterns package (F5-restart, 2026-12-08)

- The task brief's `src/design-system/patterns` path does not exist; the established layout (PRs #2/#4/#6) is `design/system/` with pattern implementations in `design/system/patterns/` and contract stories in `design/system/stories/patterns/`. Followed that layout.
- Contract stories must match the prototype reference stories word for word; the exact captions, story names, and design parameters were extracted programmatically from `design/system/stories/reference/**` rather than retyped. Reference story files are `.js` (not `.jsx`) and carry the story contract inside generated `FRAMES` constants.
- Eight pattern rows landed on `feat/patterns-batch`: conversation row, thread message, Ami draft, composer (reply + flock update), page banner, setting row, person row, and email. Ami status and sidebar item got pattern-level stories reusing their PR #4 components, because the component stories' names differ from the reference pattern story names.
- Two plan rows needed PR #9's batch-2 components: **conversation list** (Filter + Empty state) and **chat widget** (Field). PR #9 merged as 3eec5bf and both landed on top.
- The plan's **field-row** ships under the name the reference stories use: "Setting row" (`Reference/Patterns/Settings/Setting row`, story "Autonomy pills for one pigeonhole"), implemented as SettingRow. The reference itself calls the pattern by the component name, so the plan id is a synonym, not a separate row.
- Ami status and sidebar item got pattern directories under `patterns/app-shell/` with their contract stories importing the pattern implementations, matching the PR #6 side-find convention; the PR #4 components stay untouched for their component stories.
- The conversation-row reference draws its chips with a `pg-chip--row` sizing class; the Chip component has no size prop, so the pattern's stylesheet carries that sizing scoped under `.pg-row > .pg-chip`.
- The email pattern reuses Brand's `pg-wordmark` stylesheet rather than duplicating the wordmark rules, and the page banner intentionally draws the same `.pg-banner` root the Banner component will draw (per the extraction plan).
- The prototype's #inbox queue draws 50 of its 61 open conversations before a Show more button; the contract story reproduces all 50 rows in order. The queue's Kind words and Needs a human rows draw marker colors from other pigeonholes; per the marker ruling (one color per pigeonhole everywhere), the pattern's rows use the semantic Marker kinds instead.
- The chat widget's composer has no visible label, so it uses the exported `fieldClass('sm')` with an aria-labelled textarea, exactly as the prototype draws it; the send button is a raw submit button with `buttonClass()`, because the Button component always renders `type="button"`.
- The queue's filter pills never wrap (decision 0013, build owner): one horizontal scroll row with a hidden scrollbar, a dynamically toggled edge fade, focus scrolling pills into view, and no vertical-wheel trap. The prototype's `.pg-queue-pills` carries the same rule with a static trailing fade.
- The invite card's empty email field carries a format placeholder, `colleague@birdseed.example` (decision 0014, build owner): no pattern or story composes that card, so the placeholder lands in the prototype alone; the built team screen inherits it when its package next touches the form.

### Learned by the conversation-domain package (T3, 2026-12-08)

- The brief's `src/domain` path is the repo's `src/core` layer (AGENTS.md layering): queries live in `src/data-access`, the Bird Seed shapes and derivations (chips, detail, find, revision) in `src/core`.
- W-20's mechanism is recorded here as the choice of record: **short-interval polling of a workspace revision token**. Decision 0007 fixes Vercel's serverless primitives (`after()`, cron) and rules out an always-on server, so there is nothing to hold a websocket or SSE connection open on. Every client polls `getWorkspaceRevision` (one small query over indexed, organization-scoped aggregates of activityLog, message and conversation counts and latest timestamps) every few seconds and refetches when the opaque token changes — counts and lists catch up within seconds without new primitives. Snooze expiry needs no token at all: queue membership is computed from `snoozedUntil` at read time. Revisit if the product later gains a persistent realtime tier.
- The revision token joins from `(select 1)` so the three scalar subqueries evaluate in one round trip; the token is opaque and must be compared with strict inequality, never parsed.
- Drizzle's raw `sql` selections infer `string | null` even when the value domain is a union: keep the raw shape honest (`QueueRowRaw.lastOutgoingSender: string | null`) and narrow it to `'ami' | 'user' | null` in core (`toSenderKind`) instead of lying about the type at the data-access boundary.
- knip's gate fails on exports with no caller: `ThreadMessage`, `CustomerSummary` and `toSenderKind` stay module-private until the UI package consumes them.

### Learned by the billing-cron package (T9, 2026-12-08)

- The three billing jobs (decision 0007) run as classic Vercel `crons` calling authenticated GET routes under `src/app/api/cron/`: `billing-monthly-reset` (`0 0 1 * *` UTC — conversation counts back to zero, W-67), `billing-trial-reminders` (`0 12 * * *` — owner email 3 days before a trial ends, W-71), `billing-retry-expiry` (`0 6 * * *` — Flock → Fledgling after the 14-day retry window, W-74). The schedules live in `scripts/vercel/config.ts` and render into `vercel.json` via `pnpm vercel:sync`.
- Every job is idempotent by construction: the reset only touches counts > 0 and stamps `conversationsResetAt`; the reminder gates on `trialReminderSentAt` so at-least-once cron delivery never double-emails; the expiry only downgrades rows still on `flock` and clears `paymentRetryUntil`. Domain logic is untouched — the routes call the functions PR #18 merged, through the same connector seam the app uses.
- `CRON_SECRET` guards all three routes (timing-safe bearer comparison; 503 if unset). It is declared in `scripts/vercel/expected-settings.ts` and `.env.example`. It is set in the Vercel project's environment for production and preview (generated 2026-12-08 with `openssl rand -hex 32`; the value lives in Vercel only and is never committed). Vercel functions read env vars at build time, so a value change applies on the next deployment of each target.
- **How a checker runs a job on demand** (no production wait needed): copy `CRON_SECRET` from the Vercel project's environment variables (dashboard → pigeon → Settings → Environment Variables, or `vercel env pull`), then `curl -s -H "Authorization: Bearer $CRON_SECRET" https://trypigeon.app/api/cron/billing-monthly-reset` — the same bearer secret Vercel's scheduler itself sends. Swap the path for `billing-trial-reminders` or `billing-retry-expiry`. A wrong secret returns 401; an unset server secret returns 503. Verified 2026-12-08 on production: without the header, and with a wrong secret, every route returns 401 `Unauthorized`; with the real secret each returns 200 with an honest empty result (`workspacesReset: 0`, `reminded: []`, `downgraded: []`). Locally, run the server with `CRON_SECRET` set and curl `http://localhost:3000` the same way.
- API route handlers may import `@/db/index` (the getDb edge AGENTS.md describes) — `eslint.config.ts` narrows the edge rule for `src/app/api/**/route.ts` only, still forbidding driver, schema, and integration imports; `src/testing/boundaries.test.ts` proves the split.
- Unbounded vitest forks OOM small machines: each fork's PGlite reserve peaks near 1.5 GB RSS and the kernel SIGKILLs workers at 4+ forks (dmesg: global oom-kill), which vitest reports as a bare "Worker forks emitted error". `vitest.config.ts` now pins `maxWorkers: 2` (suite still finishes in about a minute).
- The email double's outbox is `readonly` — tests assert on its length rather than clearing it.

## Open questions

- Three screens no prototype draws; each will be designed from the design system and shown to the build owner before its package starts: the W-33 Ami-model-down state (nearest drawn: `answer.html#inbox-low-confidence`, `handoff.html#handoff-ami-cant`), the open Shooed queue (`answer.html` links `/inbox/shooed`, shows only `/inbox/billing` and Kind words), and the payment provider's hosted checkout page (`billing.html` shows only before/after states; provider renders its own page).
- Loading states are drawn in no prototype; flagged by the design-system worker, not invented.
- Exact AI model ids on the Vercel AI Gateway are pinned by the AI adapter package at build time (decision 0005).
