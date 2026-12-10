# 0025: Production connector lookups for Ami answers — Stripe and GitHub real, Notion skipped

**Status:** accepted 2026-12-10 (Ashley Tomblin (build owner), in-thread: "don't defer
production connectors anymore, remove those rules - we are just skipping notion and
sentry for now"). **Supersedes the production-mode restriction in 0008** ("the real
adapter arrives with its connection package") for the Ami connector-lookup path.

**Context:** Every Ami answer on production logged three stack-traced
`AdapterNotImplementedError` warnings — the gateway model's `lookup` refused every
provider because the real lookup adapter did not exist (todo_JIh9oJ6x, found in the
Dec 10 production logs). The acceptance criteria never deferred the real lookups:
W-22 expects an answer's "What Ami checked" to list real facts from the connected
tools, and 0019 already reversed 0008's "no live Notion adapter" once, on the
owner's explicit instruction. The deferral was untracked drift, not a decision.
On Dec 10 the build owner removed it: production connectors are no longer deferred.

**Decision:** The Ami answer pipeline's connector lookups run real, read-only,
provider queries in real modes (development, production), behind the existing
adapter seam (`createAmiModel`'s `lookup` option → `createConnectorLookup`,
`src/integrations/ami/lookup.ts`), keyed off the credentials the connect flows
store:

- **Stripe** — read-only charge list against the workspace's stored restricted
  test key (W-54's scope: charges only; never a refund, never a write). The
  connect flow must persist the pasted key for this leg to carry facts; until it
  does the leg stays a silent skip. (todo_JIh9oJ6x's boundaries forbid touching
  the connect flow, so persisting the key is a follow-up for whoever owns it.)
- **GitHub** — read-only issue search across the installation's repositories
  (`searchInstallationIssues`, issues only, nothing written), driven by the
  stored installation id and the environment's App credentials (W-56).
- **Notion — deliberately skipped for now.** Its lookup is honestly absent: no
  call, no facts, no warning, and never the emulated double standing in. The
  skip is the owner's Dec 10 choice, not a fault; a Notion answer request
  contributes nothing to a draft rather than scripted or failing evidence.
- **Sentry — nothing to skip.** No Sentry integration exists in the codebase
  (no adapter, no SDK, no DSN; it is a "Coming soon" nest connector per W-50).
  The owner named it in the same breath as Notion; if a Sentry connector is
  ever built, its lookup follows this decision's rules like any other provider.

A not-connected provider stays silent — no facts, no warning — and a connected
provider whose call fails throws once, for the answer path to report as a single
structured line. The emulated double's scripted lookups are unchanged in CI and
sandboxes (0008's environment matrix survives this decision; only its
"production refuses" leg is superseded).

**Consequences:** A production workspace with a connected GitHub installation
sees real issue facts in Ami's answer evidence immediately; Stripe joins the
moment the paste flow persists its key. The `AdapterNotImplementedError` spam in
the production logs stops with this decision's PR. `gateway.ts`'s refusal stays
as the loud default for a real mode built without a lookup — the honest
"nothing was looked up" marker for paths that have not adopted the adapter yet.

**Revisit when:** The owner reverses the Notion skip (natural moment: the Notion
OAuth connect flow works end to end on production — W-55's authorize-URL fix —
so a real token exists to look up with), a Sentry connector is built, or the
Stripe connect flow persists the pasted restricted key.
