# 0026: Contributor terms — inbound = outbound with a DCO sign-off, no CLA (Phase 0, item 0.8)

**Status:** accepted 2026-12-10 (open-source Phase 0; decided by Ashley Tomblin,
build owner)

**Context:** `CONTRIBUTING.md` carried a placeholder TODO asking, once the
license was chosen, what the inbound contribution terms should be and whether
to require a DCO sign-off or a Contributor License Agreement. The license
question is settled (AGPL-3.0, per the Phase 0 record on main), so the
contribution-terms question is the remaining open item before publishing.

**Drivers:** A CLA gives the project a license grant beyond the open license,
at the cost of a signature flow, a legal artifact to maintain, and a barrier
that measurably deters drive-by contributors. An inbound = outbound model
with a DCO keeps the project's rights simple — every contribution is licensed
under the project license, nothing special accrues to the maintainers — while
the signed-off-by line preserves a lightweight provenance attestation that
tooling (`dco` bots, `git -s`) can verify.

**Decision:** Contributions are inbound = outbound: whatever a contributor
submits is licensed under the project's license (AGPL-3.0), and no rights
beyond that are claimed. Each commit must carry a DCO sign-off
(`Signed-off-by: Name <email>`, typically via `git commit -s`); there is no
CLA and no separate agreement to sign. The `CONTRIBUTING.md` placeholder is
replaced with these terms.

**Consequences:** Contributing is friction-free — no portal, no signature —
but the project has no exclusive license to contributor code and cannot
relicense the project without the consent of every contributor. Commits
missing a sign-off are held at review; wiring the trailer check into CI is a
small follow-up so the rule is machine-enforced rather than
reviewer-enforced. Contributors who cannot sign off (for example, an employer
restriction) cannot land their patch as-is.

**Confirmation:** The `CONTRIBUTING.md` License section shows the inbound =
outbound terms and the DCO requirement in place of the TODO; a checker
confirms a repo-side CI check for the `Signed-off-by` trailer is configured,
or files the follow-up that adds one.

**Revisit when:** The project needs a relicensing path, a corporate
contribution flow, or a maintainer-side legal grant — any of those reopens
the CLA question and needs a new decision record.
