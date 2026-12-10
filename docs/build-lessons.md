# Build lessons that outlast the build diary

The full build notes and the design-system extraction pipeline are preserved at
git tag `archive/design-extraction` (the commit just before the repo cleanup).
What follows are the lessons that keep applying to this repo.

- **A dark surface must name its text color in the same rule.** `menu.css` painted the
  aria-current menu row `--raised` dark and left the text inheriting `--ink`, a 1.34:1 pair, axe serious on the
  phone Pages sheet at 390px. The prototype's ground-on-raised pairing existed only inside `.pg-phone-sheet`
  (the design-system Sheet's class), a class the app's Pages sheet never renders, so the fix belongs on the
  source rule, and a contrast test now pins the token pair. When a rule sets a background, pair the
  foreground in that rule, not in a narrower scope that only some renderers inherit.
- **Prototype media queries are load-bearing when porting.** A collapse that only
  applies at `min-width: 800px` must be ported with its media query, not
  unconditionally; flattening it once defeated the shared 44px touch target at
  every width (axe serious, WCAG 2.5.8). Floor any collapsed link at 24px on desktop.
- **No flexbox in email HTML: table layout only.** Gmail strips `display: flex`,
  `gap` and CSS shorthands like `font`, so layouts built on them collapse in the
  inbox even when previews and Storybook render fine.
- **Never run `pnpm db:reset` against the production database.** It truncates every
  table, and the shared Neon carries other live workspaces. Demo reseeds are
  workspace-scoped, and re-run right before a demo walk: live intake re-drifts the
  demo within minutes.
- **Q-6's demo numbers are load-bearing everywhere** (inbox counts, pigeonhole
  counts, daily numbers, invoice dates). Change nothing in the seed without
  checking every count it feeds. The activity log is append-only with who and
  what; treat any UPDATE or DELETE on it as a defect.
- **Copy rules:** no em dashes and no banned words ("ticket", "tag", "label",
  "chatbot", "AI assistant", "undefined") in visible text. The prototypes embed
  the ban list themselves; grep hits on those arrays are not violations.
- **ESLint `no-restricted-imports` groups are gitignore matchers:** a plain `*`
  crosses `/`, so `@/core/*` bans nested paths; negation inside one group object
  (`['@/core/*', '!@/core/shared/**']`) carves out exceptions; extglobs
  (`@/core/!(shared)*`) silently match nothing.
- **A person-directed action must not borrow the intake pipeline's verdict
  steps.** "Ask Ami for a starting point" ran the full answer pipeline and
  re-sorted the conversation it was asked about (95% → 78%); gate sort,
  re-route and counter side effects behind the mode, and persist the
  distinction a row renderer needs at the write site (the holding line rides
  `message.is_holding_reply`, so the queue can say "Ami stepped back" instead
  of "Sent by Ami").
- **Verification mechanisms (test sign-in, clock override, fault switches) are
  off-production only**, with stated boundaries the deploy-parity check proves
  (decision 0010).
- **Never put an unbounded lock-taking statement ahead of a streamed boundary's
  first byte.** An unbounded `failStaleSendingDrafts` UPDATE before the detail
  page's first chunk is how the pane reached a forever-Loading state; flush
  under a short budget that logs and proceeds, and keep unbounded catch-up on
  the scheduled sweep.
- **A catch's `error instanceof Error ? error.message : <sentence>` ternary is
  a leak, not a guard**, because it only covers the non-Error branch, so provider
  status lines sail through to query params. The failure sentence is a named
  constant in `src/core/shared/text.ts`, the catch always takes it, and the
  raw error goes to `console.error` first.
- **When a loop's iteration is an upsert, its return belongs after the loop.**
  A clustering pass that upserted and returned on its first threshold hit
  always matched the already-live hunch, so no second distinct problem could
  ever raise one.
- **Drizzle migration numbers are a shared race.** Two branches generating
  migrations from the same base both claim the next `NNNN_*.sql` slot; the
  first to merge wins and the loser must renumber the SQL file, its
  `meta/<n>_snapshot.json`, and the journal entry, repointing `prevId` at the
  winner's snapshot.
- **On a Node-20 machine the repo's Vitest default reporter crashes when
  printing failures** (`Map.groupBy is not a function`) and the run is fine,
  only the formatter dies; `--reporter=json --outputFile=…` shows the real
  details. The repo pins Node 24; CI runs 24.
- **Some runtimes' `FormData` constructor rejects entry iterables**
  (`new FormData([['k','v']])` throws), so build test form data with
  `new FormData()` plus `.set()`.
- **A JSX comment only works *inside* JSX.** Above the root
  element the braces parse as an object literal followed by a second expression
  ("Expected `,` or `)` but found `Identifier`"); a comment that explains a whole
  element belongs above `return (` as plain `//` lines, and `{/* … */}` belongs
  between children. The same trap in reverse: a raw `//` line inside JSX needs
  conversion to `{/* … */}` when moved across the root.
- **A connector built "per workspace" must still check that the workspace
  connected anything.** In emulated mode the scripted double answers every call,
  so a builder that hands it out unconditionally makes "no Gmail connected"
  untestable and the honest fallback unreachable. `gmailConnectorForWorkspace`
  reads the connector row first and returns `undefined` when the workspace holds
  no connected Gmail, in every mode, so callers fall to their next channel
  instead of riding a connection that does not exist. Related: a sender address
  invented from the workspace name (`support@<slug>.example`) is not a fallback,
  it is a refusal wearing a costume: Resend rejects the domain outright. When a
  fallback chain ends, end it: return "nothing sent," write no marker, and let
  the next call try again.
- **A failure sentence is never allowed to quote the machine.**
  The reply-send alert led with whatever the provider adapter returned; the checker caught
  "Gmail has no thread 0dffa1e2-…" on screen. `notSentWords` now refuses any reason
  carrying an internal id and falls back to the designed sentence; and a record line that
  reports a count must know whether that count is zero: `flockUpdateLine` said "Sent to
  all 0" for a failed update because the same line template serves every tally. Copy that
  counts things needs its zero case worded separately. The honest failure words
  (`UPDATE_NOT_SENT_WORDS`) and the count words are not two tones of one message, they are
  two messages.
- **A reference selector that assumes a different nesting is dead code, not a
  safety net.** The sweep's missing list padding (D-4) traced to the reference's
  `.pg-shell-main:has(.pg-inbox) > .pg-queue` rule never matching production's
  `.pg-inbox > .pg-inbox-list > .pg-queue` nesting, with a local `padding: 0`
  override masking the miss. Port the rule to the real nesting (scope
  desktop/phone explicitly), then pin the nesting-to-rule contract in a static
  CSS test, so the next restructure cannot silently strand a reference rule.
- **A validated credential that is not stored is validation theater.**
  The Stripe paste flow proved the restricted key against Stripe's API and then threw it
  away; the row's `accessToken` stayed null, and the real-mode lookup the very next merge
  built read exactly that column, so the Stripe leg stayed a silent skip on every workspace
  that had connected Stripe (decision 0025's revisit-when). The fix is one field on the
  connect flow's existing upsert (`connect.ts`); the test walks paste → row →
  `createConnectorLookup` → facts with the key captured against every console sink and
  every response body, because a secret's leak surface is the whole path, not its writer.
- **A composite popover body opts out of the popover's own focus contract, so the call site must carry it (menus package · D-25 to D-27).**
  The phone Menu sheet renders with `contentRole="none"`, so its own menu runs and person card cannot sit
  inside one `role="menu"`, which also stands down MenuPopover's focus-on-open effect. The sheet opened
  with focus still on the Menu button behind the scrim, and nothing failed anywhere else, because every
  other menu is a plain run. The fix belongs at the call site, and one frame late: the body's mount effect
  runs before the popover's opener record (child effects fire first), so a synchronous focus would make
  the popover record the sheet's first item as "where focus was" and return focus, on Escape, to a node it
  then unmounts. Deferring the focus move by one frame leaves the record holding the Menu button and the
  item still focused. When a library component's convenience prop disables behavior the call site relies
  on, the call site owns that behavior, and re-checks it against the record, not the assumption.

- **A base64url segment cannot carry a literal `|` (AL-10).** Appending a replay
  marker outside the encoded claim (`claim + '|replay'`) failed the signed-state verifier's
  alphabet check, so every replay-trip state died at verify time with nothing said. Encode the
  marker inside the base64url payload and strip it after decoding; legacy address-only states
  still decode unchanged.
- **The page's "Connected" and the sync's workspace selection must read one predicate
  (connector sync work).** Both read the connector table, but the sync selects connected
  Gmail rows WITH an access token while the card rendered any `state='connected'` row, so one
  tokenless-but-stamped row is the "disconnected while working" lie. `honestConnectorState`
  (`core/shared/connector-state.ts`) now drives the cards and both counts: deployed mode
  demotes a tokenless stamped Gmail row to Needs attention. Mode-awareness is load-bearing:
  emulated CI rows and the demo reseed's display row are legitimately tokenless.
- **The server-actions contract test walks every `'use server'` export with the TS
  compiler API.** A new form-action taking FormData must reference a Zod schema
  (`z.`/`.safeParse(`/`*Input.`) in its body or the whole suite fails. Reuse the edge's
  existing schema, and the address dialog parses with the same `SupportAddressInput` setup
  step 1 uses, rather than a hand-rolled predicate.
- **A control that renders but is not wired into the submit is a decoration.**
  The New pigeonhole dialog drew the Autonomy segmented control and its save called
  `addPigeonhole` without the level, the server action accepted no autonomy field, and the
  domain hardcoded `autonomy: 'draft_only'`, three layers each assuming another carried
  the picker's value, so every new hole landed at Draft only however it was picked. The
  edit path worked because its save passed `level` end to end; create now does the same
  (dialog → action → domain, the level validated against `AUTONOMY_LEVELS` at the edge).
  When a form control misbehaves, diff its submit payload against a sibling that works
  before theorizing about state.
- **A native `<dialog>`'s Escape never reaches React's `onCancel`.**
  The dialog's `cancel` event does not bubble, so React's delegated prop silently
  never fires and the browser closes the element behind React's back: the scrim
  stayed mounted, intercepting every click, and a deep-link param survived a
  reload. Listen for `cancel` on the element itself (`addEventListener`) and
  hand the gesture to the close owner; and check that a dialog call site
  actually passes its `onClose`; the pigeonhole dialog rendered the component
  without it, so even a correctly owned Escape had nothing to call.
- **A chat's stored subject is its first message, so every duplication is a truncation mismatch (chat presentation package · D-11, D-15 to D-18, D-20).**
  A chat has no subject line, so the stored subject is derived from the first message, and every place
  that derived it at a different width showed the same words twice or cut mid-thought. The durable fix
  is one derivation (`chatSubjectFromText`, first line to 120 chars) used at write time, with each
  display layer cutting its own view (the list clamps two lines, the H1 wraps), never a second cut
  stored anywhere. The same shape drove the other finds: a synthetic visitor address reaching the
  panel through a mapper that did not filter it, and unknown facts rendered as placeholders because
  the mapper worded absence instead of omitting the row. When a value crosses a seam, the seam
  decides plumbing vs. displayable once, and every consumer trusts that answer.
- **A server-render crash is a client React #441 (S-1).** The settings screen's recurring
  minified #441 was never a client bug: the first-workspace create raced itself (two requests in the
  sign-in's redirect chain each read no workspace, each picked the same first free slug), and the loser's
  Postgres 23505 escaped the server render, which React reports client-side as #441 with a hash of the
  server message. The fix belongs at the create's transaction boundary: catch the unique violation,
  re-read membership, resolve to the winner, and the regression test is a db test that commits a
  concurrent winner between the loser's read and its insert. When a production-only minified error has
  no client-side suspect, decode the digest by reproducing server-side failure first, not by auditing
  the client tree.
- **The public marketing site is the one place that does not use the design
  system (owner direction, PR #258).** The sweep's drift
  finding (S-2) read the site's hand-rolled buttons, cards and chips as a
  refactor target, but the owner ruled the marketing pages may keep their own
  `pg-*` rules and layout CSS, because the site's fidelity bar is the prototype, not
  the component library. Sweep fixes there still ship, as site CSS (the
  hero's full-width button stack below 480px) and shared markup (one 404
  screen both sessions draw). Check which fidelity bar governs a surface
  before refactoring it; and when a shared screen must render outside its
  layout (the 404 in the app shell), the component imports its own
  stylesheets, because layout CSS cannot reach a route Next renders without the
  group layout.

- **The self-host mode lever is one env's presence, judged in one predicate.**
  There is no SITE_MODE (research confirmed it never existed). Self-hosted
  means `appEnv === 'production' && siteWidgetKey === undefined`
  (`isSelfHostedLanding` in src/env.ts), the same SITE_WIDGET_KEY whose
  presence gates the widget script. Hosted sets the key, so its landing page
  and widget are unchanged; a fork sets none, so `/` redirects to /sign-in.
  Do not add a second mode env; extend the predicate if a third behavior ever
  needs the lever.
- **Gateway auth fails at request time, not at boot.** The real Ami adapter no
  longer throws when AI_GATEWAY_API_KEY/AI_GATEWAY_MODEL are unset: the fetch
  falls back to `getVercelOidcToken()` per request (never cache it, because tokens
  rotate within the hour) and the model id defaults in gateway.ts. Off Vercel
  there is no OIDC token, so the refusal names the fix. If you add another
  gateway call, it inherits this for free; never cache the token at module
  scope.
- **Sender identity is one env-sourced constant, not a string to copy.** Five
  send sites carried their own `'Pigeon <hello@trypigeon.app>'` (auth's magic
  link, team invitations, and three billing emails); a self-hoster's
  EMAIL_FROM would have followed none of them. All five now read
  `pigeonSender()` (src/emails/pigeon.tsx) → `getEnv().emailFrom`, validated
  by `parseEmailFrom` in src/env.ts. New senders: import `pigeonSender`, never
  hardcode.
- **Optional providers hide, they don't block boot.** The deployed-env guard
  demanded the Google pair; a fork without it couldn't start at all. Now only
  BETTER_AUTH_SECRET and RESEND_API_KEY are required on a deploy, `getEnv()`
  warns once per process about the omission (never per request), and the
  sign-in screen takes `googleEnabled` from the page. If you add a third
  optional provider, follow the same three pieces: env field optional, one
  line in `providerOmissionWarnings`, prop from the page. Note: the join
  screen's "Join with Google" anchor still renders without the flag; the same
  treatment there is follow-up work.
- **The pipeline's beat is the request, not the clock.** Vercel Hobby allows a
  cron at most once a day, so every freshness-sensitive sweep (send dispatch,
  flock landings) rides `after()` off the requests that already exist: intake
  (Slack, widget), a draft approval, the composer send, Sync now. The daily
  `ami-catch-up` cron is the only safety net, now with the due-send dispatch
  folded in. If you add a sweep that must run "soon after X", ask what request
  accompanies X, so do not add a schedule (decision 0027).
- **`scripts/vercel/config.ts` is the cron source of truth; run
  `pnpm vercel:sync` after editing it**, or `vercel.json` and the deployed
  schedules drift. The unit test (`src/vercel-cron.test.ts`) reads the config
  module and fails on any schedule more frequent than daily.
- **A sign-in link minted on Vercel must point at a URL that still exists
  tomorrow.** `deriveAppUrl` (src/env.ts) prefers `APP_URL`, then
  `VERCEL_PROJECT_PRODUCTION_URL` in production, then the branch/deployment
  URLs; before this, production could build sign-in links on a deployment
  URL that stops resolving the moment the next deploy lands.
- **A phase promise made in the widget is only kept if the queue, the chip
  and the pipeline all read it the same way.** The widget can say "A person
  will answer here." while the conversation still sits in its sorted hole
  ("Sent by Ami", absent from the Needs you count, sortable by the catch-up
  pipeline), because the promise lives in UI copy, the state in five other places.
  The fix threads one fact (handed off, last outgoing is Ami) through all of
  them: the visitor handoff moves non-paused leashed chats into Needs a
  human, the Needs you predicate counts a handed-off thread owed a person's
  reply, the status chip derives Needs you from the same inputs, the catch-up
  answerer skips the Needs a human hole outright (Trypigeon runs it at Draft
  only, which is how Ami drafted for a handoff that had no words), and the
  widget goes quiet once a person has replied, so the person-phase rule must
  bind after a person's reply, not only at the handoff. A conversation's
  owner of record is the queue, never the string the visitor last saw.
- **A gate belongs with the other gates, and its reason names itself (AL-3,
  amendments 2–4).** The chat Send path first grew a standalone W-29 block
  that moved the thread and wrote a note but skipped the holding line; the
  visitor got silence and the copy was generic. Folding the deterministic
  matcher into `replyWithinLeash`'s gated set routes it through
  `fileHoldingReply` (message, move, note, activity in one place), and the
  rule's own `HandoffReason` rides along as an override so the chip and the
  note carry "Prices and contracts always go to a person" instead of a
  manufactured step-back. Separately: chat's send-alone path must not write a
  `sent` draft; `ami_draft_sent_unique` (W-32) reserves that row for the
  dispatch pipeline, so decision-record parity for a chat send is the
  send-dispatch work's, not the chat edge's.
- **A clock that follows a person cannot trust a geo header.** Vercel's
  `x-vercel-ip-timezone` is the egress IP's geo zone, not the browser's, and it is
  not always there. The edge derives it from a geo lookup of the connecting IP (it
  also overwrites any client-supplied value, so it cannot be spoofed), and a
  datacenter or VPN egress geolocates to the wrong region or gets no header at all
  (the checker's Eastern browser behind an Oregon egress read exactly UTC-8), while
  `Intl.DateTimeFormat().resolvedOptions().timeZone` inside a Vercel function is UTC
  regardless. When a page's clocks must follow the person, render with the header
  zone as the hydration-safe start and adopt the browser's own Intl zone in a client
  effect (features/ami/viewer-zone.ts), never during the hydration render.
- **A PR number is not stored anywhere, so the PR read discovers it.** The
  linked-issue row keeps only repo + issue number; GitHub ties a pull request to
  its issue with a `cross-referenced` event on the issue's timeline, whose source
  number is the PR's (issues and PRs share one numbering). `findPullRequestForIssue`
  (src/integrations/github/api.ts) reads the timeline, filters same-repo
  references, and takes the first merged PR (else the first candidate) through the
  existing `getPullRequest`. The scripted double models the association explicitly:
  a fixture PR's `forIssueNumber` field, and the default fixture ties PR 219 to
  issue 212. If you ever add a stored PR number, this discovery read is the thing
  to retire.
- **Exactly-once for the landing comment lives in the return-flight ledger, not
  in GitHub.** `commentOnLandedIssue` (core/flocks/landings.ts) writes a
  `landing_comment` ledger row before the send and a `landing_comment_sent` row
  after; any retry finds the sent row and sends nothing. The accepted caveat: a
  crash between send and mark-sent can still double-comment on a cold retry; the
  db test covers that path. A faulted or refused comment is a named partial case
  in the ledger (K-11 convention); the landing still succeeds. Unknown errors
  rethrow, because they are bugs. New ledger event kinds join the union in
  `recordReturnFlightEvent` (data-access/flocks.ts).
- **Landing is now PR-driven as well as checker-driven.** `checkFlockLandings`
  asks the workspace's GitHub connector whether the linked issue's PR has merged;
  a merged PR writes the same `shipped` status the checker's simulation route
  writes, and the flock lands through the one existing path. A missing read (no
  connector, no PR, or a faulted call (faults are caught) skips the flock until
  the next sweep. A workspace whose issues are linked but has no GitHub connector
  never lands by PR; the stored `shipped` status still lands it.
- **Slack's bot token is a per-workspace row everywhere.**
  `flockLiveConnectors(db, organizationId)` now reads the workspace's Slack
  connector row (the optionalConnector pattern, mirroring
  `flockLandingsConnectors`); a workspace without one gets `slack: undefined`
  instead of a synchronous `AdapterNotImplementedError`, which is what made the
  merge-simulation route 500. Emulated mode still returns the double with no row
  and no token. The org is only known inside `simulateFlockMerge`'s builder
  callback, so the route builds delivery there, not before the call.

