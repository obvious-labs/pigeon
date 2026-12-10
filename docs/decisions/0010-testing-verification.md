# 0010: Testing and the verification plan
**Status:** accepted 2026-12-08 (the build owner, via decision cards)
**Decision:** Vitest with PGlite carries unit and integration tests in CI (no network); agents verify end to end by walking the deployed main build with the agent-browser skill and the autobuild-qa evidence capture. One check setup for every checker: axe scan with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`, widths 1280 px and 390 px, evidence named `<criterion-id>-<step>-<width>.png` attached to the tracker row. One writer per status: each track tab of the acceptance-criteria workbook is written only by that track's checker; the lead writes "merged"; the Q-bar tab is written by the lead from track checkers' evidence.

**Mechanisms (criterion need → mechanism → building package):**
| Need | Mechanism | Built by |
| --- | --- | --- |
| Signed-in session (all W/K/Q tracks) | Test sign-in off production: magic-link capture from the emulated email adapter, plus a dev-only session route that works only when `ALLOW_TEST_SIGNIN` is set; recipe in the repo | F6 verification mechanisms |
| Checker accounts per role | Seeded personas (Wren owner; Kwame teammate; Nell, Viktor customers) in the seed | F3 seed and reset |
| Model down (W-33, W-37) | AI double's forced failure mode via fault switch | F4 test doubles |
| Connector refusals (W-31, W-54, W-59) | Emulated adapters' error modes; a live-mode Stripe key fixture for the W-54 refusal | F4 test doubles |
| Data (W-12 counts, W-22 facts, W-41 numbers, K-1 flocks) | Bird Seed seed exactly matching the prototypes | F3 seed and reset |
| Time (W-2 15 min, W-24 undo 10s, W-17 snooze, W-71 trial, W-74 retries) | Clock override honored only off production; on-demand schedule triggers | F6 verification mechanisms |
| Clean slate | Seed reset restores any workspace in under 20 seconds (Q-6); checkers reset after each walk; release candidate deployed from a fresh seed | F3 seed and reset |
| Customer email arrives (C-1, C-4) | Email intake off production: the emulated sender script delivers a signed `email.received` event to the intake webhook, which routes it by support address into the right workspace's inbox; recipe in the repo | Inbound-email intake package |
**Consequences:** Mechanisms are production code with a stated boundary (absent from the production build); the deploy-parity check proves the boundary. Criterion dependencies order the checks: foundations before tracks; track 2 before anything signed-in.
**Confirmation:** No criterion reaches "verified" without a mechanism-backed walk on the combined build.
**Revisit when:** A criterion's mechanism proves impossible to keep out of production.
