# Pigeon v1 build notes

Decisions live in `docs/decisions/` (one record per area; the spec links there, it does not repeat them). Read the records before you start work; add what you learn below in the same pull request as your work.

## Learned

- Greenfield on 2026-12-08: single initial commit, no tooling. The scaffold package sets the stack (decisions 0001-0002) and the repo's `AGENTS.md`.
- All eleven prototypes share a byte-identical `:root` token block (md5 6dc42c95, 114 tokens); extract the design system from `answer.html` first (see `design/system/EXTRACTION-PLAN.md` on `feat/design-system`).
- Design-system `compare` refs: the reference screenshots for viewport-sized samples (screens, layouts, fixed overlays) include the prototypes' state-switcher notice and sometimes an unapplied state, so they read as false diffs; story renders are correct (details in `design/system/DECISIONS.md`, 2026-12-08). Component-level samples match cleanly — trust component `compare`, verify screens by eye.
- Storybook: run it from the production build (`storybook build`), not the dev server — the dev server dies of V8 heap exhaustion while transforming the 197-story module graph on this sandbox. The preview config is a plain default export (`@storybook/react-vite/node` exports `defineMain` but not `definePreview`).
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

## Open questions

- Three screens no prototype draws; each will be designed from the design system and shown to the build owner before its package starts: the W-33 Ami-model-down state (nearest drawn: `answer.html#inbox-low-confidence`, `handoff.html#handoff-ami-cant`), the open Shooed queue (`answer.html` links `/inbox/shooed`, shows only `/inbox/billing` and Kind words), and the payment provider's hosted checkout page (`billing.html` shows only before/after states; provider renders its own page).
- Loading states are drawn in no prototype; flagged by the design-system worker, not invented.
- Exact AI model ids on the Vercel AI Gateway are pinned by the AI adapter package at build time (decision 0005).
