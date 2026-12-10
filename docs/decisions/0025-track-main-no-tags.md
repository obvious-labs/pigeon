# 0025: Track main — no tags or release notes for now (Phase 0, item 0.7)

**Status:** accepted 2026-12-10 (open-source Phase 0; decided by Ashley Tomblin,
build owner)

**Context:** Self-hosting docs currently tell operators to read release notes
for manual upgrade steps, but the open-source TODO in `docs/self-hosting.md`
notes there are no tagged releases or release notes yet and asks for a
versioning scheme before promising upgrade paths. Choosing a semver scheme
now would commit the project to a release cadence and a deprecation
discipline it does not yet have, on top of the ongoing v1 build.

**Drivers:** The project is still changing quickly on a single integration
branch; inventing version numbers before the first public deploy would be
fiction operators would then rely on. The cheapest honest answer is to state
what actually exists: one branch, continuously deployed.

**Decision:** Track `main`. The published repository gets no version tags and
no release notes for now; self-hosters deploy from `main` and read the docs
and migration behavior instead of a changelog. The versioning TODO in
`docs/self-hosting.md` is superseded by this record.

**Consequences:** Self-hosters get fixes and changes as soon as they merge,
with no upgrade boundary to plan around beyond the existing
expand-then-contract migration guarantee. There is no pinned version to
report bugs against, and no rollback reference other than a git commit. The
`docs/self-hosting.md` sentence about reading release notes needs a small
follow-up edit to stop promising them (docs-only, not done in this record).

**Confirmation:** A checker confirms the repository carries no `v*` tags, that
release notes are absent, and that this record is the only stated versioning
position in the docs.

**Revisit when:** External self-hosters exist in meaningful numbers, a
breaking change needs an upgrade path, or a support conversation cannot
proceed without a reported version — any of these triggers choosing a real
tagging scheme.
