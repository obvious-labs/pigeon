# 0030: Invitation roles

**Status:** accepted 2026-12-10, decided by the build owner.

**Context:** The invitations table carries a nullable role column the UI never used. Decision 0003 fixed v1 to one role distinction (owner vs member). The team-management build (#328/#329) adds remove, role change, and revoke; the build owner chose to include invite-time role selection.

**Drivers:** Owners should be able to bring someone in directly as an owner; the role column already exists; #328 requires the invitations UI to change anyway.

**Decision:** We will let the inviter choose the invitee's role (member or owner) at invite time. Accepting an invitation grants the invited role. The role set remains owner/member — 0003's distinction stands; this record supersedes 0003 only where 0003 implied invites always create members.

**Consequences:** The accept flow must write the invited role; the invite form gains a role picker; a direct owner invite interacts with the last-owner guard only after acceptance. The nullable role column is now written and read.

**Confirmation:** A db test proves accepting an owner invitation creates an owner member row; the UI role picker is covered in the UI work package.

**Revisit when:** a third role is introduced.
