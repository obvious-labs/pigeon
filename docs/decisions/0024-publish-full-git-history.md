# 0024: Publish the full git history (Phase 0, item 0.5)

**Status:** accepted 2026-12-10 (open-source Phase 0; decided by Ashley Tomblin,
build owner)

**Context:** Before opening the repository, the open-source prep work raised
whether the published history should be the full commit log or a squashed
"initial import". The full history credits the real build process and preserves
bisectability, but it also publishes everything the log contains — internal
task ids, sandbox paths, and any secret ever committed by mistake. Publishing
without checking that was not an option, so the scan result was set as the
gate for the decision.

**Drivers:** A full-history gitleaks scan of the repository was run and
recorded as artifact `art_z4ASQEqN`; it came back clean. With the leak gate
cleared, the remaining argument is between the honesty and debuggability of
the real log versus the tidiness of a synthetic one.

**Decision:** Publish the full git history as it stands. The clean
full-history gitleaks scan (`art_z4ASQEqN`) was the gate and it passed; no
history rewrite, squash, or filter is performed before publishing.

**Consequences:** Every commit, author, and message from the private build is
public, including the internal references it contains. Anyone can bisect or
blame across the whole life of the project. Future commits must pass the same
bar: secrets never reach a commit, because there is no longer any private
history to hide in. The doc-level TODO about scrubbing internal mentions
(`docs/README.md`) is a separate item and stays open.

**Confirmation:** Re-run gitleaks across the full history at publishing time
and confirm the result still matches `art_z4ASQEqN` before the repository goes
public. A checker verifies the published clone's history matches the private
one (`git log` hashes unchanged).

**Revisit when:** A future scan finds a secret in history, or the project
needs to retract published content — that forces a history rewrite and a new
decision record.
