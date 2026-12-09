# Deep-dive audit: what is built and what is not (Pigeon v1)

December 9, 2026 · branch `audit/deep-dive` · basis: `origin/main` at `a417225` (PR #56)

Method: every criterion in the acceptance workbook (`art_ShOTcnMH`, 125 rows across the 16
criterion sheets plus Overview) was classified from merged code on `main` and the merged PR
bodies only. The workbook's Status column was ignored (known stale). Classifications:

- **BUILT** — merged code implements the criterion; PR number(s) and key files cited.
- **PARTIAL** — some merged code, but the criterion is not fully met; what is missing is named.
- **NOT BUILT** — no merged code implements it.
- **UNVERIFIABLE-FROM-CODE** — the implementation exists but the claim needs a live run
  (visual fidelity, real email delivery, latency, a11y walk).

Caveats: this audit reads code, not deployments. Where a criterion's only open question is
external (Google's consent screens, Resend delivery, a checker's 390 px walk), it is marked
UNVERIFIABLE-FROM-CODE even though the code is complete.

## Per-track summary

| Track | Sheet | Built | Partial | Not built | Unverifiable |
|---|---|---|---|---|---|
| T1 website | T1-website | 6 | 0 | 0 | 3 |
| T2 sign-in & setup | T2-signin-setup | 10 | 0 | 0 | 1 |
| T3 inbox | T3-inbox | 9 | 0 | 0 | 1 |
| T4 Ami answers | T4-answer-ami | 0 | 0 | 12 | 0 |
| T5 handoff | T5-handoff | 1 | 3 | 3 | 0 |
| T6 tune Ami | T6-tune-ami | 1 | 1 | 7 | 0 |
| T7 connectors | T7-connectors | 0 | 3 | 7 | 0 |
| T8 team | T8-team | 5 | 0 | 0 | 0 |
| T9 billing | T9-billing | 2 | 11 | 2 | 1 |
| T10 feedback | T10-feedback | 2 | 0 | 0 | 0 |
| T11 flocks | T11-flocks | 11 | 1 | 0 | 0 |
| T12 email customer | T12-email-customer | 0 | 1 | 2 | 0 |
| T13 Viktor | T13-viktor | 0 | 1 | 1 | 0 |
| T14 chat visitor | T14-chat-visitor | 5 | 0 | 0 | 0 |
| T15 Slack | T15-slack | 0 | 1 | 0 | 0 |
| Q-bar | Q-bar | 2 | 2 | 1 | 6 |
| **Total** | | **54** | **24** | **35** | **12** |

## The mailbox-read HTTP 500: root cause

**Symptom:** an HTTP 500 when the mailbox read runs for a workspace whose Gmail is not
connected (or whose Gmail call or Ami sort fails).

**Root cause:** `runSetupRead` (`src/core/setup/service.ts`) returns a guarded
`{ error }` result for exactly one failure — a missing or unconnected Gmail row
("Connect your support inbox first."). Every other failure in the function **throws,
uncaught**:

1. **`CredentialModeError` from adapter construction.** In production mode
   `createGmailConnector` (`src/integrations/gmail/index.ts`) throws
   `CredentialModeError` when the stored connector row has no `accessToken`
   (`accessToken: gmail.accessToken ?? undefined`). A workspace that connected Gmail in
   emulated mode (tokenless connection, `completeGmailConsent`'s emulated branch) or lost
   its token hits this before any read starts.
2. **Gmail API failures.** `connector.fetchMessages()` (`src/integrations/gmail/api.ts`)
   throws plain `Error`s ("Gmail list failed (401/403/…)") on any non-OK response.
3. **`SetupReadError` from a failed Ami sort.** `sortRecentMail`
   (`src/core/setup/read.ts`) intentionally stops the read on a failed sort and throws
   `SetupReadError`.

None of the three is caught: `runSetupRead` has no try/catch, and the calling edge
`runSetupReadAction` (`src/app/onboarding/actions.ts`) also has none — it only maps the
one guarded `{ error }` shape. A thrown error escapes as an unhandled server-action
exception, which Next.js serves as HTTP 500. (The wizard's client `.catch` converts it to
the sentence "The read could not run. Reload this step to try again." — the UI degrades,
but the action still 500s and the real reason is never shown.)

**Fix direction:** wrap the adapter construction, the fetch, and the sort in the same
`{ error }` result shape the not-connected case already uses, naming the failure
(`CredentialModeError`, Gmail status, `SetupReadError`) so the card reports it instead of
the function dying.

## Track-by-track findings

### T1 — website (9)

| ID | Class | Evidence / reason |
|---|---|---|
| P-1 | UNVERIFIABLE | Copy and structure in code (`src/app/(site)/page.tsx`, PRs #13, #21); word-for-word visual match needs a live walk. |
| P-2 | BUILT | Site renders with DB down: decision 0012 mechanism, `(site)` group split (#14), live footer status check (#28). |
| P-3 | BUILT | PR #30 — session cookie swap, all account actions read "Open Pigeon" → `/inbox/all`. |
| P-4 | BUILT | PRs #13, #22 — changelog entries newest first, same signed in or out (#30 deliberately skips session wiring on doc pages); no edit path exists in the app. |
| P-5 | UNVERIFIABLE | Phone menu + no sideways scroll implemented (#21, #41 are app-side); the 390 px site walk needs a live run. |
| P-6 | BUILT | "Start free" → `/sign-in?intent=start` (#13, #25). |
| P-7 | BUILT | PR #54 — pricing CTA marks `pigeon_signup_intent=flock-trial`; first signed-in load starts the 14-day trial via `startTrial`. |
| P-8 | UNVERIFIABLE | `/privacy` "Your data, plainly." and `/terms` "The short version." built, copy diffed against the prototype (#13, #30); word-for-word and plan-match checks are a live walk. |
| P-9 | BUILT | `NotFoundScreen.tsx` renders "This page flew off." with the site chrome; footer links clickable after #50. |

### T2 — sign-in & setup (11)

| ID | Class | Evidence / reason |
|---|---|---|
| W-1 | UNVERIFIABLE | Screen flow + single magic-link email fully coded (#25, #40); that one email actually arrives via Resend needs a live run. |
| W-2 | BUILT | 15-minute single-use links, "That link has expired" + resend (#25). |
| W-3 | BUILT | No enumeration — identical screen and email for unknown addresses, tested (#25). |
| W-4 | BUILT | Google sign-in, minimal name+email scope (#25). |
| W-5 | BUILT | First sign-in creates the workspace; Acme / "Sam's workspace" naming rule (#37). |
| W-6 | BUILT | Four-step wizard, back, skip 1 and 3, resume from the saved step (#37); Replay release fixed (#57). |
| W-7 | BUILT | Read-and-send Gmail scopes for one address; malformed address refused client-side with the exact sentence (#37; client refusal hardened in #57). Real Google consent screens are the only live residue. |
| W-8 | BUILT | Step 2 shows the eight built-ins plus Ami's read tally, on demand with progress (#37, bounded read in #53). |
| W-9 | BUILT | Step 4 leash levels, Release Ami, "All set — Ami is in the air", pre-release send gate (#37). |
| W-10 | BUILT | App pages redirect to `/onboarding` until finished; Replay setup reopens at the saved step (#37, #57); signed-out guard (#25). |
| W-11 | BUILT | Sign-out destroys the session and navigates; back button cannot resurrect the inbox (#25, navigation hardening #47). |

### T3 — inbox (10)

| ID | Class | Evidence / reason |
|---|---|---|
| W-12 | BUILT | Live org-scoped sidebar counts (#32, real counts #56) over the seed that pins the exact numbers (#10, #15). |
| W-13 | BUILT | Main inbox excludes Shooed by `nameKey` (#16, rendered #32). |
| W-14 | BUILT | All / Needs you / Ami handled / Snoozed / Done filters as SQL predicates, counts agree (#16, #32). |
| W-15 | BUILT | Rows with customer, time, subject, snippet, status chips (#16, #32). |
| W-16 | BUILT | Conversation detail: thread with channel labels, "Sorted by Ami, N% sure", assignee, customer facts (#16, #32). |
| W-17 | BUILT | Snooze/done/reopen computed at read time; Done filter reopen (#32). |
| W-18 | BUILT | Move updates both counts and appends the activity-log line (#32). |
| W-19 | BUILT | Workspace-scoped find with phone Find sheet and "No matches" (#32). |
| W-20 | BUILT | Revision-token polling (#16) refreshed by queue pages (#32); "within a few seconds" is the only live residue. |
| W-21 | UNVERIFIABLE | Phone queue→conversation flow and bottom sheets implemented (#32, scroll lock #41); the phone-frame walk needs a live run. |

### T4 — Ami answers (12) — all NOT BUILT

No draft-review, approval, send, undo, or takeover UI or route is merged. PR #61
(`feat(ami): draft, approve, undo and send Ami's replies in the inbox`) is **open, not
merged**. What exists is precursor only: the schema (send-once index, undo deadline — #7),
the seeded drafts including Nell's $58.00 refund (#10, #15), and a read-only draft render
in the conversation detail (#32). There is no send path: nothing calls `sendGmailReply`.

| ID | Class | Reason |
|---|---|---|
| W-22 | NOT BUILT | "What Ami checked" facts panel not rendered; `ami_fact` rows seeded only. |
| W-23 | NOT BUILT | No draft review UI; detail renders the draft read-only (#32). |
| W-24 | NOT BUILT | No approve-and-send, undo window UI, or Stripe refund call. |
| W-25 | NOT BUILT | Undo window exists as schema/deadline only (#7). |
| W-26 | NOT BUILT | No draft editing. |
| W-27 | NOT BUILT | No "Take it from here" composer. |
| W-28 | NOT BUILT | Autonomy levels stored and enforced in the leash (#37) but no send path exists to govern. |
| W-29 | NOT BUILT | No refund path or guard rails in a send flow. |
| W-30 | NOT BUILT | Confidence gate data exists in schema; no sort-into-inbox pipeline renders "Needs you" from it. |
| W-31 | NOT BUILT | No send-failure surface. |
| W-32 | NOT BUILT | Send-once unique index (#7) exists; no approval race to arbitrate. |
| W-33 | NOT BUILT | No model-down catch-up path; no email intake pipeline at all. |

### T5 — handoff (7)

| ID | Class | Evidence / reason |
|---|---|---|
| W-34 | BUILT | Needs-a-human queue with "Ami stepped back from these…" and the three reason chips (#15 seed, #46 render). |
| W-35 | PARTIAL | Holding reply + "Promised a reply today" chip render from the handoff record (#46); the automation that sends a holding reply a minute after an inbound email does not exist (no email intake). |
| W-36 | PARTIAL | Handoff fields and holding-reply rendering exist (#46, schema #7); the full "The rule / The facts / Worth knowing" note card is not drawn. |
| W-37 | NOT BUILT | No reply composer, no "Ask Ami for a starting point". |
| W-38 | NOT BUILT | No "Loop in Marisol" control or log write. |
| W-39 | PARTIAL | Done/reopen and "Sent by Wren" chip machinery exist (#32, #46); a person's reply cannot exist yet (T4 unmerged), so the flow cannot run. |
| W-40 | NOT BUILT | No escalation automation (second angry message / asks for a person) on any intake. |

### T6 — tune Ami (9)

| ID | Class | Evidence / reason |
|---|---|---|
| W-41 | NOT BUILT | `/ami` is `PlaceholderPage`; no today's-numbers screen. Activity log exists (#7, written by #32). |
| W-42 | PARTIAL | Append-only activity log built and written by snooze/done/move (#7, #32) and flock events (#45); Ami-side lines (sorted/drafted/sent/undone/refunded) cannot occur while T4 is unmerged. |
| W-43 | NOT BUILT | No Pause/Resume Ami anywhere in `src/`. |
| W-44 | NOT BUILT | House rules seeded (3 rules, #10) but no add/remove UI or enforcement. |
| W-45 | NOT BUILT | `/pigeonhole-settings` is `PlaceholderPage`. |
| W-46 | NOT BUILT | No edit-owner/level screen (autonomy writes exist only in setup step 4, #37). |
| W-47 | NOT BUILT | Shell has a new-pigeonhole row stub (#8) but no add action, uniqueness refusal, color, or queue. |
| W-48 | BUILT | Satisfied by absence: no delete/merge/reorder code exists, and Shooed never reaches the inbox (#16, #32). |
| W-49 | NOT BUILT | No rename-workspace action. |

### T7 — connectors (10)

`/connectors` is `PlaceholderPage title="Connectors"` — the screen does not exist. Data,
scopes, and several adapters do.

| ID | Class | Evidence / reason |
|---|---|---|
| W-50 | NOT BUILT | Placeholder page; the three groups and "6 of 6" exist only in the sidebar's seeded counts. |
| W-51 | NOT BUILT | Scope strings live in seed/config (#10) but no connector card renders them. |
| W-52 | PARTIAL | Gmail connect (OAuth consent, token storage) works (#37) and the REST adapter can send replies (#5, `api.ts`); no inbound pipeline brings new email into the inbox — the criterion's core promise is unmet. |
| W-53 | PARTIAL | Inbound Slack intake + thread reply posting work (#31), but there is no Slack OAuth connect flow (Pigeon never "asks Slack" for scopes), no refusal copy, no disconnect. |
| W-54 | NOT BUILT | No Stripe connect flow; the billing Stripe adapter (#18) is separate and emulated. |
| W-55 | NOT BUILT | No Notion integration. |
| W-56 | NOT BUILT | No GitHub connector for issue commenting; flocks read a known PR only (#45), and the production GitHub adapter is unimplemented by design (#53 note). |
| W-57 | PARTIAL | The snippet (`public/widget.js`) and origin allow-list gate exist (#36, #58) and `chat_widget` sites are modeled (#7); no Manage surface to copy the snippet or add/remove sites. |
| W-58 | NOT BUILT | No disconnect control. |
| W-59 | NOT BUILT | No "Needs attention" state or sidebar count drop. |

### T8 — team (5)

| ID | Class | Evidence / reason |
|---|---|---|
| W-60 | BUILT | PR #39 — `/team` roster with titles and addresses, "Invite a colleague". |
| W-61 | BUILT | PR #39 — invitations email (emulated link surfaced), pending list, refusals, seat check before send. Actual email arrival is the only live residue. |
| W-62 | BUILT | PR #39 — teammates share the workspace's inbox/pigeonholes/flocks through org-scoped queries (#16); billing has no member-visible surface at all yet. |
| W-79 | BUILT | PR #39 — the four join states, including "This invitation can't be used" with who to ask and "Already joined? Sign in". |
| W-63 | BUILT | PR #39 isolation tests plus #56's fix (the shell's demo fallback, not a data leak); every query filters `organizationId` (#16). |

### T9 — billing (16)

The domain layer is real (#18), the crons run (#26), the trial starts from the pricing CTA
(#54) — but `/billing` is `PlaceholderPage` and PR #59 (the Billing page) is **open, not
merged**. Criteria that name the screen cannot pass.

| ID | Class | Evidence / reason |
|---|---|---|
| W-64 | NOT BUILT | No Billing screen; the Bird Seed subscription data is seeded (#10). |
| W-65 | PARTIAL | New workspaces start on Fledgling in the state machine (#18); no screen shows the usage. |
| W-66 | PARTIAL | The 80-of-100 notice decision exists in metering (#18); no team-facing notice is rendered. |
| W-67 | PARTIAL | Past-100 behavior in the domain (#18) + monthly reset cron (#26); the inbox's one-line explanation does not exist. |
| W-68 | BUILT | Third-seat invitation refused before any email (#18 domain, #39 team refusals with the prototype copy). |
| W-69 | PARTIAL | One-trial start with no card works (#18, #54); no screen shows "Flock trial", days left, or the end date. |
| W-70 | PARTIAL | Checkout service shows plan/seats/total before payment (#18); no Add-a-card UI and the real Stripe adapter is emulated. |
| W-71 | PARTIAL | 3-day reminder email + downgrade + card-keeping all ship (#18, #26, #11 templates); the "3 days left" banner and the over-seat reply limitation are not implemented. |
| W-72 | PARTIAL | The +$29.00 quote before sending exists (#18, #39); no Billing surface reports the join, new total, or the no-charge note. |
| W-73 | PARTIAL | Invoices with receipts and owner emails are in the domain + templates (#18, #11); no invoice list or receipt screen. |
| W-74 | PARTIAL | 14-day retry window, owner email, retry-expiry cron (#18, #26); no "Your last payment didn't go through." banner or update-card flow. |
| W-75 | PARTIAL | Cancel-to-period-end, undo, "Start Flock again" in the state machine (#18); no cancellation UI. |
| W-76 | NOT BUILT | Owner-only visibility rules have no surface to enforce them on. |
| W-77 | BUILT | Money rule: no charge without a confirmed amount; stored amounts match Stripe to the cent, tested including a $0.01 rejection (#18); test mode everywhere. |
| W-78 | UNVERIFIABLE | The billing page it measures does not exist yet. |
| W-80 | PARTIAL | Change-card domain call (#18); no UI, no "Card changed" surface. |

### T10 — feedback (2)

| ID | Class | Evidence / reason |
|---|---|---|
| W-81 | BUILT | PR #33 — notes newest first with writer/time/status, empty state, 30-second self-refresh. |
| W-82 | BUILT | PR #33 — New note dialog, empty-note refusal, workspace-scoped creation; status is makers-only by absence of any update path. Delivery to GitHub/Slack ships in #43. |

### T11 — flocks (12)

PR #45 built the whole track end to end (with the scripted/emulated connectors), #51
mounted the hunch banner on the inbox, and the tests cover the threshold, dedupe,
validation, arming, idempotent landing, switched-off delivery, and partial delivery.

| ID | Class | Evidence / reason |
|---|---|---|
| K-1 | BUILT | Ranked list with member counts, in-air vs landed (#45; seed data #10). |
| K-2 | BUILT | Hunch banner with make-flock and dismiss-forever tombstone (#45, mounted above the inbox list #51). |
| K-3 | BUILT | Three-distinct-customers threshold in the core, tested (#45). |
| K-4 | BUILT | Detail page: people/teams counts, quotes, issue progress, Return flight card (#45). |
| K-5 | BUILT | Per-person auto-join, count-once, hooked into Slack intake after message intake (#45, #31). |
| K-6 | BUILT | Issue-link form with validation and the "No issue has that number…" refusal (#45). |
| K-7 | BUILT | Arming with append-only change log and switch (#45; event table because activity-log rows need a conversation). |
| K-8 | BUILT | Preview note on the card before anything sends (#45). |
| K-9 | PARTIAL | The landing check, per-channel notes, and nobody-twice idempotence are built and tested (#45), but the merged-PR signal is a stored `shipped` status write — the GitHub connector cannot discover the fixing PR, so a real landing depends on the simulation route (#64, open, guards the cron when the adapter is absent). |
| K-10 | BUILT | Switched-off landing sends nothing — tested (#45). |
| K-11 | BUILT | Partial-delivery count with a write-once-to-just-those-people retry (#45). |
| K-12 | BUILT | Flock-wide update from the sender's name on each person's own channel/thread (#45). Real-channel delivery is emulated until the connector packages land. |

### T12 — email customer (3)

The missing piece for this whole track is the **inbound email pipeline**: there is no
route, poller, or webhook that turns an incoming Gmail message into a conversation (the
only intake is Slack's, #31). `fetchMessages` exists in the Gmail adapter but nothing
calls it in production.

| ID | Class | Evidence / reason |
|---|---|---|
| C-1 | NOT BUILT | No inbound email intake; nothing puts Nell's email in the inbox, sorts it, or drafts. |
| C-2 | PARTIAL | `sendGmailReply` can post into the customer's thread from the connected address (`src/integrations/gmail/api.ts`), but no send path invokes it — "from Ami at Bird Seed" is never produced. |
| C-3 | NOT BUILT | Thread-joining on a customer reply requires the intake that does not exist. |

### T13 — Viktor (2)

| ID | Class | Evidence / reason |
|---|---|---|
| C-4 | PARTIAL | The holding reply renders from the seeded handoff record with its sent-at time (#46), but the automation that sends it within a minute of an inbound email does not exist (no email intake, no auto-send). |
| C-5 | NOT BUILT | No person-reply send path (depends on T4/T5 composers). |

### T14 — chat visitor (5)

| ID | Class | Evidence / reason |
|---|---|---|
| C-6 | BUILT | Chat page with exact prototype copy on allowed origins (#36) + the embed launcher and snippet (#58). |
| C-7 | BUILT | Ami answers in the chat with "Thanks, that works" and "Talk to a person" (#36); the widget's model wiring was fixed in #53. Seconds-level latency is the only live residue. |
| C-8 | BUILT | Handoff to Needs a human, waiting state, and the person's reply polled into the same chat (#36). |
| C-9 | BUILT | Email capture + pagehide beacon fallback send the team's reply by email (#36); actual delivery is a live run. |
| C-10 | BUILT | Key-and-origin gate on the `/widget` document render, single refusal copy (#36, #58), gated API routes. |

### T15 — Slack (1)

| ID | Class | Evidence / reason |
|---|---|---|
| C-11 | PARTIAL | Intake route with signature verification, channel→workspace mapping, idempotent conversation creation, and thread reply posting all ship (#31) — but production still runs the connector seam without a real Slack adapter (#31 tradeoff), and there is no Slack OAuth connect flow to establish the shared channel. |

### Q-bar (11)

| ID | Class | Evidence / reason |
|---|---|---|
| Q-1 | UNVERIFIABLE | The tokenized design system derived from the prototypes exists (#2–#12, #42); "every screen matches" is a live walk over the whole app. |
| Q-2 | UNVERIFIABLE | Phone frames, sheet locks (#41), and 44px targets are built; the 390 px + keyboard/focus walk needs a live run. |
| Q-3 | UNVERIFIABLE | One-primary-button and confirmation rules are design decisions in the screens; a per-screen audit walk is needed. |
| Q-4 | UNVERIFIABLE | Specific sentences exist (W-7, #61 target, #39 refusals); the universal claim needs a walk of every error state. |
| Q-5 | UNVERIFIABLE | PRs assert grep-clean copy; a code-wide scan cannot decide what is user-visible text. |
| Q-6 | BUILT | Seed + reset with exact counts and reset idempotence (#10, #15, #35 — two consecutive resets verified); no secrets rendered by the screens read. |
| Q-7 | BUILT | The shell frame at both widths with the exact menu words, signed-in person (#48), and live counts (#56); words pinned by tests (#8, #42). |
| Q-8 | PARTIAL | Site 404 exists (P-9); the **app-frame** 404 ("That page isn't here" with "Back to the inbox") is not implemented — no app `not-found.tsx` carries it. Most links go somewhere real per the feature PRs. |
| Q-9 | UNVERIFIABLE | Per-person voice and demo-workspace purity are content audits; the seed and copy tests support it but a walk decides. |
| Q-10 | PARTIAL | Pigeon's own emails are built, table-based, and word-pinned (#11, #38, #40) from `hello@trypigeon.app`; customer-sent mail (Ami's reply, holding reply, flock notes) has templates (#11) but no production send path, and phone rendering is a live check. |
| Q-11 | NOT BUILT | No `error.tsx` boundary exists in the app group — "Something went wrong on our side" appears nowhere. |

## What the merged history actually covers

- **Foundations and the shell** (#1–#12), inbox plumbing (#16, #32), seed (#10, #15, #35),
  and the public site (#13, #21, #22, #28, #30, #34, #50) are solid.
- **Sign-in/setup** (#25, #37, plus fixes #27, #40, #47, #53, #57) is the most complete
  customer journey.
- **Team, feedback, flocks, and the chat widget** are functionally complete from code
  (#39, #33/#43, #45/#51, #36/#49/#58).
- **The Ami loop** (T4) is the largest gap: its UI PR (#61) is still open, and without a
  send path T5/T12/T13's reply halves and T7's Gmail round-trip cannot pass.
- **Connectors (T7) and Billing (T9) screens** are placeholders; both domains have real
  logic beneath missing pages (#59 open for billing).
- **Inbound email** (T12, parts of T5/T13) has no pipeline at all — the single biggest
  architectural gap behind C-1/C-3/C-4 and W-52's inbox half.
