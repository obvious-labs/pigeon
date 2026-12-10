# 0008: External services and connectors
**Status:** accepted 2026-12-08 (the build owner, via decision cards).
**Amended 2026-12-10:** the production-mode restriction on Ami connector lookups
("the real adapter arrives with its connection package") is **superseded by
0025** — production lookups for Stripe and GitHub ship read-only; Notion is
deliberately skipped for now.
**Decision:** Each connector sits behind an adapter with three modes (emulated / development / production) chosen by environment. Connectors and their minimal scopes: Gmail (read and send the connected support address only, W-7, W-52), Slack (read shared customer channels, post replies in-thread, W-53), Stripe connector (the team's own account, test accounts only in v1, read charges/subscriptions/invoices, refund only what a person approved up to $200, W-54, W-29), Notion (read-only, W-55), GitHub (comment on issues and read pull requests in linked repos only, W-56, K-6), and the chat widget (site allow-list, C-10). Sentry and Linear show "Coming soon" (W-50) and are not built.
**Context:** Every connector card states exactly what Pigeon may do (W-51); revocation shows "Needs attention" (W-59).
**Consequences:** OAuth apps for Google, Slack, Notion and GitHub must be registered by a person in each console (redirect URLs known after first deploy). Hand-written fakes only where the emulator lacks coverage.
**Confirmation:** Adapter tests assert scope limits; the startup guard blocks production credentials off production.
**Revisit when:** A connector needs write access beyond the criteria (refused: nothing beyond criteria).

**Amended 2026-12-09 (todo_O780tOC1):** The mode guard now runs in both directions for mailbox reads — `assertNotEmulatedOnDeployed` (`src/integrations/modes.ts`) makes a deployed environment (preview, production) refuse the emulated adapter even when a caller forces the mode, pinned by `service.db.test.ts`. Prompt: the T12/T13/T15 "demo mail in production onboarding" report traced to hard-coded prototype copy in the setup wizard's past-mail preview (see BUILD-NOTES), not to the adapter path; the guard addition is defense in depth.
