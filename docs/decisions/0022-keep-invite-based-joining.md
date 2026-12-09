# 0022: Keep invite-based joining (S-3) — no code change

**Status:** accepted 2026-12-09 (OD-9 work order, defect S-3)

**Decision:** Team joining stays invitation-based exactly as it is: an owner
invites a teammate by email (W-61), the magic link lands at
`/join/<invitationId>`, and accepting creates the membership (W-79). No
sign-up path, no workspace-creation-per-person beyond the auto-created
first workspace (W-5), and no join-by-domain flow. S-3's fix is the
decision to change nothing.

**Context:** The OD-9 defect review raised whether the open-invite flow is
itself the defect — a member's invite link reaching the wrong inbox. The
verification showed the flow already refuses every weak point: the invite
email is addressed to one mailbox, the acceptance route re-checks the
signed-in account against the invitation's email and burns the token on a
mismatch, used and expired invitations have their own screens
(`team.html`'s `invite-expired`), and seat limits gate the acceptance
(W-61). The real harm in the reported defect was landing in the wrong
workspace after accepting — which is S-4's resolver tie-break, fixed in
decision 0020, not an invitation-design problem.

**Consequences:** Joining a workspace still requires an invitation from
someone already in it. The resolver flip (0020) makes the acceptance
actually land the person in the workspace they joined, which is the
behavior the invite flow always promised. If Pigeon later wants
join-by-domain or shared workspace discovery, that is new product surface
and needs its own decision record.
