# 0031: Owner gate scope

**Status:** accepted 2026-12-10, decided by the build owner.

**Context:** #329: the only server-side role checks are billing and onboarding. The build owner answered five scope questions; two answers went against the recommendation and are recorded deliberately.

**Drivers:** Workspace settings belong to its owner; the spec's Track B refusals; the build owner's explicit choices.

**Decision:** We will enforce owner-only on: sendInviteAction; connector connect/disconnect/revoke and connector-settings mutations; all Ami mutations (house rules add/remove, pause/resume, autonomy); pigeonhole and workspace-settings mutations. We will keep member-accessible, deliberately: OAuth callback completion (the owner gate binds at connect initiation only — a member holding an in-flight trip can finish the connect); Sync now (a member can trigger Gmail pulls and send kicks); and onboarding/replay mail-consent steps (only Release Ami is owner-only). An owner may remove or demote themselves only when another owner exists; the last owner can never be removed or demoted.

**Consequences:** A member can complete a handed-off connect trip and trigger syncs that send on the workspace's behalf — accepted by the build owner against the recommendation. Every owner gate goes through one shared helper; no ad-hoc role checks.

**Confirmation:** One db test per gated action proving member refusal (real requireRole, mocked context, on PGlite); a pin test proving callbacks and Sync now remain member-accessible; all run in CI.

**Revisit when:** audit logging or a SOC 2 review reopens Sync-now or callback access.
