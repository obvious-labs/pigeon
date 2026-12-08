# Pigeon v1 build notes

Decisions live in `docs/decisions/` (one record per area; the spec links there, it does not repeat them). Read the records before you start work; add what you learn below in the same pull request as your work.

## Learned

- Greenfield on 2026-12-08: single initial commit, no tooling. The scaffold package sets the stack (decisions 0001-0002) and the repo's `AGENTS.md`.
- All eleven prototypes share a byte-identical `:root` token block (md5 6dc42c95, 114 tokens); extract the design system from `answer.html` first (see `design/system/EXTRACTION-PLAN.md` on `feat/design-system`).
- Copy rules verified clean on 2026-12-08: zero em dashes and zero banned words ("ticket", "tag", "label", "chatbot", "AI assistant", "undefined") in visible text across all prototypes. The prototypes embed the ban list themselves; grep hits on those arrays are not violations.
- Q-6's demo numbers are load-bearing everywhere (Inbox 61, pigeonhole counts, W-41's daily numbers, invoice dates). Change nothing in the seed without checking every count it feeds.
- The activity log (W-42) is append-only with who and what; treat any UPDATE/DELETE on it as a defect.
- Verification mechanisms (test sign-in, clock override, fault switches) are off-production only, with stated boundaries the deploy-parity check proves (decision 0010).

## Open questions

- Three screens no prototype draws; each will be designed from the design system and shown to the build owner before its package starts: the W-33 Ami-model-down state (nearest drawn: `answer.html#inbox-low-confidence`, `handoff.html#handoff-ami-cant`), the open Shooed queue (`answer.html` links `/inbox/shooed`, shows only `/inbox/billing` and Kind words), and the payment provider's hosted checkout page (`billing.html` shows only before/after states; provider renders its own page).
- Loading states are drawn in no prototype; flagged by the design-system worker, not invented.
- Exact AI model ids on the Vercel AI Gateway are pinned by the AI adapter package at build time (decision 0005).
