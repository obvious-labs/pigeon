# 0015: OD-4 verification (the audit build's checks)

**Status:** accepted - December 9, 2026, decided by the build owner.

**Context:** The OD-4 work order re-verifies the December 9 code audit against current main and implements its recommendations in 13 trunk-first packages. The build changes no user-facing behavior beyond error and loading boundaries, so most criteria have nothing to walk in a browser; verification must still be evidence-based and done by someone who built nothing of the package.

**Decision:**
1. Criteria are verified at code level: `pnpm check` (typecheck, lint, format check, knip, `db:check`, and the unit/db/design tests — offline, no secrets) on each PR and again on merged main.
2. Checkers are agents who built nothing of the package: they review the merged diff and run `pnpm check` at the merge commit.
3. Guardrail criteria OD4-15–18 — the work order's four out-of-scope constraints — are verified once, by diff review of all merged PRs, at the Check step.
4. Tracker writing: the lead agent is the only writer of the OD-4 workbook ("OD-4 acceptance criteria"); builders and checkers send status changes with evidence links. The workbook has one sheet, so the one-writer rule is enforced by convention.
5. Release gate: all 18 criteria verified, or carrying a "not met yet" reason the build owner has seen, followed by the final re-check on merged main.

**Consequences:** Every criterion is verifiable offline by running `pnpm check` locally or on the PR; no prototype walk, preview evidence, or new secret is needed for this build.

**Revisit when:** a package lands user-facing behavior beyond the error and loading boundaries — its criteria then need walked preview evidence per decisions 0010 and 0011.
