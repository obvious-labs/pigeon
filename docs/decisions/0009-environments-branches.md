# 0009: Environments, branches and the release
**Status:** accepted 2026-12-08 (the build owner, via decision cards, per the signed work order)
**Decision:** Trunk-first: one task is one PR merged straight into main once its checks pass; there is no release or preview branch. Main's deployment is the combined build checkers walk. "The release" means the build owner's sign-off on main, after every criterion is verified or carries a seen "not met yet" reason and the final re-check has run from a fresh seed. Preview deployments are per-PR and excluded from checker walks except where a mechanism must not exist in production (each such boundary is proved by the deploy-parity check).
**Context:** The work order sets this explicitly; the tech-decisions skill's warning about unverified work reaching production is answered by the release gate: the sign-off happens after checkers walk the deployed main build.
**Consequences:** Main is always deployed; incomplete features ship dark behind Vercel flags rather than on branches.
**Confirmation:** CI (build + lint + tests) gates every merge; the tracker's PR-link column ties each criterion to its evidence.
**Revisit when:** A contributor outside the build joins the repo.
