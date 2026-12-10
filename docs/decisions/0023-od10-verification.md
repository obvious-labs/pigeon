# 0023: OD-10 verification — code-level criteria, offline checks, lead-held tracker

**Status:** accepted 2026-12-09 (OD-10 work order, P1 — planned as decision 0020 in the
spec draft; renumbered to 0023 because main took 0020–0022 in the meantime)

**Decision:** The OD-10 build changes no user-facing behavior beyond the error pages'
retry affordance, so criteria are verified at code level: full `pnpm check`
(typecheck, lint, format, knip, db:check, unit/db/design tests — offline, no secrets)
on each PR and again on merged main; checkers are agents who built nothing of the
package, reviewing the merged diff and running `pnpm check` at the merge commit; the
re-verification rule is auditable from each package's PR notes (lines checked,
findings recorded as stale). Guardrail criteria G-1–G-6 are verified by diff review
of all merged PRs at the Check step. Tracker writing: the lead agent is the only
writer of the OD-10 workbook (builders and checkers send status changes with evidence
links). Release gate: all criteria verified or carrying a build-owner-seen "not met
yet" reason, then the final re-check on merged main.

**Context:** The OD-10 spec (work package P1) called this record "decision 0020" in
draft; while P1 was in flight, the OD-9 thread landed decisions 0020 (workspace
resolver newest membership), 0021 (canonical origin) and 0022 (keep invite-based
joining) on main, so this record takes the next free number.
