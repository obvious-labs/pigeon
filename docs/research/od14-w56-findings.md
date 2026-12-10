# OD-14 research: map the GitHub adapter wiring, flock surfaces, and the merge-simulation Slack-token bug (W-56)

Read-only research for work order OD-14, which closes W-56 (T7-connectors sheet). Every
file, line, and state name below was read from this checkout at `origin/main`
(3870ae5) on 2026-12-10. No code was changed.

**Load-bearing assumption to check before the build commits:** the W-56 brief frames the
remaining gaps as "the issue-comment and PR-read methods have no production caller" plus "the
merge-simulation endpoint 500s". This document confirms both, and adds a third finding the
brief does not name: `checkFlockLandings` claims in its docstring that it "asks GitHub whether
the pull request that fixes it merged", but the code never calls GitHub — it only reads the
stored `issueStatus === 'shipped'` flag (`src/core/flocks/landings.ts:373-402`). If OD-14 is
meant to make landing PR-driven (not merely checker-driven), that gap is the same shape as the
two named ones and should be decided with the build owner before the spec freezes. What would
confirm or break it: whether the checker's merge-simulation route remains the only thing that
writes `issueStatus: 'shipped'`, or whether the landing cron should read `getPullRequest`
itself.

---

## 1. The GitHub adapter

### The connector interface

`src/integrations/github/types.ts` (31 lines) — the `GithubConnector` every mode implements:

| Method | Signature (types.ts:27-29) | Return shape |
|---|---|---|
| `getIssue` | `(repo: string, issueNumber: number): Promise<IssueLinkResult>` | `{ ok: true; issue: GithubIssue } \| { ok: false; reason: string }` |
| `commentOnIssue` | `(repo: string, issueNumber: number, body: string): Promise<IssueCommentResult>` | `{ ok: true; commentId: string } \| { ok: false; reason: string }` |
| `getPullRequest` | `(repo: string, prNumber: number): Promise<GithubPullRequest \| null>` | `GithubPullRequest` with `state: 'open' \| 'merged' \| 'closed'`, or `null` |

### The real adapter (the methods with no production caller)

`src/integrations/github/api.ts` — `createGithubApiConnector(options: GithubApiOptions)`:

- `commentOnIssue` — **api.ts:132-144**. POSTs
  `/repos/{owner}/{repo}/issues/{n}/comments` with `{ body }`; returns the created comment id.
- `getPullRequest` — **api.ts:146-163**. GETs `/repos/{owner}/{repo}/pulls/{n}`; maps
  `merged_at` → `'merged'` (GitHub keeps `state: 'open'` after a merge), closed → `'closed'`,
  otherwise `'open'`; a failed call returns `null` (read failures are silent-null by design,
  unlike the search path below which throws).
- Both ride the private `githubCall<T>` helper (api.ts:44-79): mint a fresh installation token
  per call (`mintInstallationToken`, src/integrations/github/real.ts:60-88), then one
  `fetchWithDeadline` call (10 s) with the installation token in
  `githubApiHeaders(token.token)`. **A token never outlives the request** (api.ts header
  comment, lines 1-7).
- Options (`GithubApiOptions`, api.ts:15-23): `installationId` (the workspace's GitHub App
  installation id, stored at connect time in the connector row's `accessToken` column),
  `appId` + `privateKey` (the GitHub App credentials from validated env), and an injectable
  `fetchImpl` for offline tests.

### Construction and mode gating

`src/integrations/github/index.ts:24-48` — `createGithubConnector(mode, emulated?, options?)`:

- `mode === 'emulated'` → the scripted double (`createGithubDouble()` from
  `src/emulated/github-double.ts`), which is what CI and sandboxes always get.
- Any real mode (`development`/`production`) requires BOTH `options.installationId` and
  `options.appId` + `options.privateKey`; missing either throws
  `CredentialModeError` (src/integrations/errors.ts) naming `GITHUB_APP_ID` /
  `GITHUB_PRIVATE_KEY` explicitly. There is **no env var for a personal access token** — the
  only credential path is App-JWT → installation token.

The only production construction sites (all read the stored connector row):

- `src/core/flocks/connectors.ts:44-59` — `githubConnectorForWorkspace(db, env, organizationId)`:
  reads `getConnector(db, { organizationId, kind: 'github' })`; returns `null` when absent,
  disconnected, or token-less (a missing connection is a refusal, not a crash). Passes
  `installationId: row.accessToken`.
- `src/core/ami/connectors.ts:135-152` (inside `workspaceConnectorLookup`) — same pattern for
  Ami's issue-search facts, gated additionally on `env.githubAppId && env.githubPrivateKey`.

Mode resolution is `resolveAdapterMode` in `src/integrations/modes.ts:16-29`:
`ci`/`sandbox` → `emulated`, `preview` → `development`, `production` → `production`;
`assertNotEmulatedOnDeployed` (modes.ts:41-49) refuses scripted data in a deployed render.

### Adjacent, already-wired read

`searchInstallationIssues(options, query)` (api.ts:187-215) is the one real-GitHub read with a
caller (Ami's connector lookup, W-22). It is the error-handling precedent the new callers
should compare against: a refused search **throws** so the caller reports the fault; it never
returns a silent empty list for a transport failure.

## 2. The flock-landing path

### Joining (intake-time auto-join, K-5)

`autoJoinFlock(db, { organizationId, conversationId, messageText, channel })` —
`src/core/flocks/service.ts:32-89`. Production callers (each wrapped in try/catch so a flock
failure never fails the intake):

| Channel | Call site | Channel passed |
|---|---|---|
| Gmail intake | `src/core/conversations/email-intake.ts:225-231` | `'gmail'` |
| Chat widget | `src/core/conversations/visitor.ts:265-271` | `'chat'` |
| Slack events webhook | `src/app/api/integrations/slack/events/route.ts:48-54` | `'slack'` |

### Landing (K-9 to K-11) — `src/core/flocks/landings.ts`

- `landFlock(db, connectors, { organizationId, flockId, landedAt? })` — **landings.ts:166-254**.
  Idempotent (a landed flock refuses with `not_landed`); sends one personal note per member
  through `deliverNote` (landings.ts:117-163; Slack `postReply` for `'slack'` channels, the
  workspace's Gmail `sendReply` for `'gmail'`/`'chat'`).
- `checkFlockLandings(db, github, connectors, { organizationId })` — **landings.ts:373-402**.
  Iterates open flocks, skips any without a linked issue or whose `issueStatus !== 'shipped'`,
  and lands the rest. **The `github: GithubConnector | null` parameter is accepted but never
  called** — the docstring (landings.ts:366-372) promises it "asks GitHub whether the pull
  request that fixes it merged", but the implementation only reads the stored status. This is
  the drift the PR read should resolve.
- `checkAllFlockLandings(db, buildGithub, connectors)` — **landings.ts:404-428**: the cron
  sweep; builds one GitHub connector per workspace via the `buildGithub` callback.
- `simulateFlockMerge(db, connectors, { flockId })` — **landings.ts:436-470**: the checker's
  lever — marks the linked issue `shipped`, builds the workspace's GitHub connector
  (`githubConnectorForWorkspace`, landings.ts:459), and runs `checkFlockLandings` on the spot.

### Where the comment method should be called

`commentOnIssue` has no caller anywhere in production code (`grep` over `src` minus tests and
`src/emulated` finds only its definition in api.ts:132, the interface in types.ts:28, and the
double in `src/emulated/github-double.ts`). The natural call site, consistent with the landing
flow's own copy ("The fix shipped. Notes go to N people.", landings.ts:231-237), is inside
`landFlock` immediately after the flock is marked landed
(`markFlockLanded` at landings.ts:184-190) and before/alongside the per-member note loop —
commenting on the linked issue that the fix shipped, with the failure recorded in the return
flight event ledger (`recordReturnFlightEvent`) the same way a failed delivery is, per the
K-11 partial-case convention. `landFlock` currently receives no GitHub connector at all, so
wiring it in means threading the workspace's connector (or a builder) through
`landFlock`'s `FlockDeliveryProvider`-style seam — the existing pattern for exactly this
problem is the `FlockDeliveryProvider` union (fixed set | per-org builder) at
landings.ts:41-56.

### The scheduled entry point

`src/app/api/cron/flock-landings/route.ts` (GET, `cronGuard`-protected, CRON_SECRET bearer):
opens `getDb()`, builds `flockLandingsConnectors` (src/core/flocks/connectors.ts:90-119 — note
it catches `AdapterNotImplementedError` so a missing Slack adapter is a skip, not an error) and
calls `checkAllFlockLandings`. Registered in `vercel.json` crons at `*/5 * * * *`.

## 3. The flock pages

### List — `src/app/(app)/flocks/page.tsx`

K-1/K-2/K-3 screen. Reads `requireWorkspaceContext()` then, through the per-area facade
`src/core/flocks/data.ts`: `listFlocks`, `listFlockMembers`, `listOpenHunches`,
`getPigeonholeName`, `listConversationSubjects`, `listReturnFlightNotes`. Each in-the-air card
renders the linked issue's status chip via `issueStatusLabel` (src/core/flocks/copy.ts:135)
over the `ISSUE_STATUSES` enum (`investigating` → "Investigating", `in_review` → "Fix in
review", `shipped` → "Shipped"; src/core/shared/enums.ts:53-54). A PR read could surface here
as the card's meta line ("Linked to #212. Return flight is armed for all 41." in the
prototype) — but see §7: no prototype state shows PR state on the list card beyond the status
chip.

### Detail — `src/app/(app)/flocks/[flockId]/page.tsx` (358 lines)

K-4 to K-12 screen; server component. Reads through `src/core/flocks/data.ts`:
`getFlock`, `listFlockMembers`, `getFlockIssue`, `getReturnFlight`, `listReturnFlightNotes`,
`listFlockUpdates`, `listFlocks`, `getReturnFlightLastEvent`, `getPigeonholeName`
(page.tsx:28-38, data fetched at page.tsx:62-87). The linked issue's status drives
`issueProgressStepsFromDates` / `issueChipTone` (src/features/flocks/view.ts) for the Steps
pattern and the Return flight card. **This is where a PR read should surface**: the linked
issue card is the natural home for "the PR that fixes it" state (`GithubPullRequest.state` and
its `url`), and `getFlockIssue` already supplies the `repo`/`issueNumber` the read needs. The
page builds no connectors today — it reads stored rows only — so a PR read here needs the
`githubConnectorForWorkspace` seam (or a data.ts facade function that encapsulates it).

Feature components bound to this page live in `src/features/flocks/` (`LinkIssueForm`,
`RetryMissedNotes`, `ReturnFlightSwitch`, `UpdateComposer`); the actions in
`src/app/(app)/flocks/*-action.ts` (`link-issue-action.ts` calls `linkIssue` in
service.ts:96-130, the one path that exercises `github.getIssue` today).

## 4. The merge-simulation endpoint and the 500

**File:** `src/app/api/cron/flock-merge-simulation/route.ts` (POST, CRON_SECRET-guarded; not in
vercel.json crons — it is the checker's on-demand trigger).

**Why it 500s:** the route builds its delivery set with `flockLiveConnectors()`
(route.ts:26), and `flockLiveConnectors` (src/core/flocks/connectors.ts:26-35) calls
`createSlackConnector(mode)` **without a bot token**. In any real mode,
`createSlackConnector` (src/integrations/slack/index.ts:82-91) throws
`AdapterNotImplementedError('Slack', mode)` the moment `options?.botToken` is missing — it is
a synchronous throw in the factory, not a per-send failure. The route neither catches it nor
wraps the call, so every deployed invocation (`preview` or `production`) dies before
`simulateFlockMerge` runs: the 500. In `emulated` mode the double is returned and the route
works, which is why this only bites deployed environments. Compare
`flockLandingsConnectors` (connectors.ts:90-119), which **does** catch
`AdapterNotImplementedError` and degrades Slack to `undefined` — the merge-simulation route
simply uses the wrong builder.

**How Slack bot tokens are stored and accessed elsewhere** — the established per-workspace
pattern (C-11):

- **Stored:** the connect flow persists the exchanged bot token on the connector row —
  `upsertConnectedConnector(db, organizationId, 'slack', { ..., accessToken: botToken, ... })`
  (src/core/connectors/connect.ts:400-409). It is never an env var; only Slack's *app*
  credentials (`SLACK_CLIENT_ID`/`SLACK_CLIENT_SECRET`) are env-level.
- **Read:** `getConnector(db, { organizationId, kind: 'slack' })?.accessToken` —
  `amiLiveConnectorsForOrganization` (src/core/ami/connectors.ts:110-131) is the canonical
  example: it fetches the slack row per organization and passes
  `slackBotToken: slackConnection?.accessToken ?? undefined` into `amiLiveConnectors`, which
  builds `createSlackConnector(mode, undefined, { botToken })` and degrades to `undefined`
  via `optionalConnector` when there is no token (ami/connectors.ts:31-44, 64-72).
  `mapJoinedSlackChannel` (connect.ts:437-470) arbitrates channel claims the same way.

**The correct fix pattern per existing conventions** — two shapes both already in the flocks
code:

1. **Mirror the landing cron's builder** (minimal): in the merge-simulation route, replace
   `flockLiveConnectors()`'s unconditional Slack with the same try/catch
   `flockLandingsConnectors` uses — or simpler, build the per-workspace delivery provider from
   `getConnector(db, { organizationId, kind: 'slack' })?.accessToken`, passing
   `slack: createSlackConnector(mode, undefined, { botToken })` only when a token exists, and
   omitting the key otherwise (`deliverNote` already treats a missing Slack connector as the
   named K-11 failure "the Slack thread was not found" / ledger reason — landings.ts:121-124).
   A second workspace-scope candidate exists in `ami/connectors.ts`'s
   `optionalConnector`, if the fix prefers a helper.
2. **Fix the builder itself** (root-cause shaped): `flockLiveConnectors` is also used by the
   signed-in flock actions' delivery path, and its unguarded Slack construction has the same
   failure mode for any real-mode workspace without Slack connected. Whichever shape the spec
   picks, the invariant to encode is the one `gmailConnectorForWorkspace` already states in
   its docstring (connectors.ts:61-72): a missing connection is the caller's honest fallback
   signal, never a crash.

## 5. Tooling and conventions the change must follow

- **Package manager:** pnpm (lockfile `pnpm-lock.yaml`; CI pins `pnpm 10.34.9`, Node from
  `.nvmrc`, node 24 per AGENTS.md).
- **Commands:** `pnpm check` (typecheck + lint + format check + knip + db:check + all tests,
  ~4 min); `pnpm test` / `test:unit` / `test:db` (Vitest; `db` runs one in-process PGlite per
  file); `pnpm lint` (`eslint .`); `pnpm format:check`. CI (`.github/workflows/ci.yml`) runs
  typecheck / lint / format / knip / unit / db in parallel jobs on every PR; CI is fully
  offline — **every GitHub/Slack call must go through the injectable `fetchImpl` and the
  scripted doubles** (`src/emulated/github-double.ts`, `slack-double.ts`).
- **Layer rules** (AGENTS.md, enforced by `eslint.config.ts` and proven by
  `src/testing/boundaries.test.ts`): `app/features → core → data-access → db`, `core` may call
  `integrations`; edges are thin (a route parses, calls one core function, shapes the
  response); API/cron routes open the db handle themselves with `getDb()`; core never imports
  `@/data-access/*` directly (routes/pages go through the `src/core/<area>/data.ts` facades);
  mode dispatch lives in each integration's `index.ts`; only `src/env.ts` reads `process.env`.
- **Adapter conventions (decision 0008):** every third party behind an adapter with a mode;
  emulated is the default; guard violations fail loudly (`CredentialModeError`,
  `AdapterNotImplementedError`) rather than silently serving scripted data in a deployed
  environment (`assertNotEmulatedOnDeployed`). A missing per-workspace connection is a named
  refusal/skip on the action, never a crash — the K-11 partial-case pattern.
- **Error handling in landing:** adapter faults surface as `AdapterFaultError` → recorded in
  the note/event ledger (landings.ts:110-115); unknown errors are rethrown as bugs.
- **Copy:** user-facing words come from `src/core/flocks/copy.ts` (Q-5/Q-10 wording rules;
  `src/core/shared/q10-curly.test.ts` guards the quotes convention).
- **PR/commit norms:** trunk-first, one small squash-merged PR, conventional-commit titles
  (`AGENTS.md`).

## 6. Deployment and keys

Env vars are declared in `src/env.ts` (the only `process.env` reader; each accepts a
`SECRET_`-prefixed alternate, env.ts:271-281):

| Var | Purpose | Read by |
|---|---|---|
| `GITHUB_APP_ID` / `GITHUB_PRIVATE_KEY` (env.ts:53-54, 271-272) | App JWT → mint installation tokens | `githubConnectorForWorkspace` via `env.githubAppId`/`env.githubPrivateKey`; `createGithubConnector` refuses real modes without them |
| `GITHUB_APP_SLUG` (env.ts:56, 273) | The connectors page's install URL | `src/core/connectors/connect.ts:479-489` (`buildGithubInstallUrl`) |
| `GITHUB_APP_CLIENT_ID` / `GITHUB_APP_CLIENT_SECRET` (env.ts:64-65, 274-275) | The connect callback's user-authorization proof; unset ⇒ every GitHub connect refuses | connect callback (red-team audit finding 3) |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` (env.ts:67-68, 276-277) | Slack OAuth exchange | `connectSlackAccount` (src/integrations/slack/index.ts:44-70) |
| `CRON_SECRET` | Bearer for both flock cron routes (`cronGuard`, src/app/api/cron/authorize.ts) | flock-landings GET, flock-merge-simulation POST |

**No `GITHUB_TOKEN` env var exists or should be added** — the production credential is the
per-workspace installation id stored in the `github` connector row's `accessToken` column at
connect time; tokens mint from it per request.

**Slack bot tokens** are per-workspace rows too (see §4), written by the connect flow and read
by `getConnector(db, { organizationId, kind: 'slack' })`. Any OD-14 fix must read the token
from the row, never from env.

**Vercel/CI implications:** `vercel.json` registers only `/api/cron/flock-landings`
(`*/5 * * * *`); flock-merge-simulation is checker-triggered and needs no schedule. Vercel
deploys run migrations before build (`pnpm db:migrate` in `scripts/vercel/config.ts`); secrets
reach Vercel via the workspace/project secret names listed above. CI needs none of them
(offline doubles). The workspace already holds matching Obvious secrets
(`SECRET_GITHUB_APP_ID`, `SECRET_GITHUB_APP_PRIVATE_KEY`, `SECRET_GITHUB_APP_SLUG`,
`SECRET_GITHUB_APP_CLIENT_ID/SECRET`, `SECRET_SLACK_CLIENT_ID/SECRET`) — the env.ts
`SECRET_*` fallbacks read them by those names in deployed environments.

## 7. Prototypes (the only design input)

All states below are `<template data-state="…" data-label="…">` entries; desktop and a 390 px
variant exist for most. Files: `design/prototypes/`.

### `design/prototypes/flock.html` — the flock surfaces

| State name | What it shows |
|---|---|
| `flocks-list` (+ `-phone`) | `/flocks`: hunch banner, "In the air" cards with status chips ("Fix in review", "Investigating", "No issue yet") and meta lines "Linked to #212. Return flight is armed for all 41." |
| `flocks-hunch-dismissed` (+ `-phone`) | After "Not related" |
| `flocks-hunch-made` (+ `-phone`) | After "Make it a flock" |
| `flock` (+ `-phone`) | Flock detail, in the air, Return flight armed — linked issue progress Steps |
| `flock-return-flight-off` (+ `-phone`) | Return flight switched off (K-10) |
| `flock-write-update` / `flock-update-sent` (+ `-phone`) | The flock-wide update composer and its confirmation |
| `flock-no-issue` (+ `-phone`) | Flock with no linked issue |
| `flock-link-issue` / `flock-link-issue-refused` (+ `-phone`) | The "Link an issue" dialog, and its refusal of an unknown issue number (K-6) |
| `return-flight` / `return-flight-partial` (+ `-phone`) | Landed, all told / 3 of 14 notes not delivered (K-9, K-11) |
| `return-flight-by-hand` (+ `-phone`) | Landed and told by hand, pre-Return-flight |
| `return-flight-email` (+ `-phone`) | The landing note email itself (live template reference) |

### Other files with relevant states (found by name/text search)

- `design/prototypes/connect.html`: `connector-manage-github` (+ `-phone`) — the GitHub
  connector's manage card; `connector-permission-github` (+ `-phone`) — the GitHub
  connect/permission step; `connector-manage-slack`, `connector-slack-refused` — the Slack
  connect side the merge-simulation fix must not regress.
- `design/prototypes/answer.html`: `inbox` and conversation states show "Linked to #212" /
  issue references in conversation context (the flock's member threads).
- `design/prototypes/first-run.html`: `onboarding-connectors` (+ `-phone`) — connectors
  during onboarding (GitHub among them).
- No other prototype mentions merges, pull requests, or landing comments (text search over
  `design/prototypes/*.html` for "merge", "pull request", "comment" finds only the states
  above).

### Screens the W-56 walk needs that no prototype shows

1. **A flock detail state where the linked issue's PR is `merged`** — the closest existing
   state is `flock` with the progress Steps at "Fix in review"; no state draws the shipped/PR
   read outcome (`GithubPullRequest.state === 'merged'`) or a link to the PR itself. If the
   PR read surfaces on the detail page (§3), the walk needs this state or an
   owner-accepted drift row.
2. **A flock detail / list state after the landing *comment*** — no prototype shows the
   GitHub issue comment the landing posts (nor an error state for a refused comment). The
   landing's only visible prototype artifacts are the Return flight card states and the
   `return-flight-email` note.
3. **The merge-simulation failure state** — nothing draws a checker-facing error for the
   endpoint (it is API-only; the walk covers it as a backend check, not a screen — but if the
   fix changes any user-visible copy, it has no prototype either).

These gaps mirror the standing safeguard: any screen built beyond these prototypes needs the
Q-5/Q-10 walk against an owner-accepted design input before W-56 closes.
