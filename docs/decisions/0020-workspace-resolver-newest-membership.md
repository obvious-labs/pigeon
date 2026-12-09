# 0020: The newest membership wins — one workspace resolver rule

**Status:** accepted 2026-12-09 (OD-9 work order, defect S-4; supersedes the v1
oldest-organization-first resolver note under W-76)

**Decision:** When a person holds more than one workspace membership, every
workspace resolver picks the **newest membership**: the workspace whose invite
they accepted last is where they land next. The rule is one shared fragment,
`newestMembershipFirst` in `src/data-access/scoping.ts` — memberships ordered
by `member.createdAt` descending, with the member id ascending as the
deterministic tie-break for memberships minted in the same instant — and both
resolvers order by it: `getWorkspaceIdForUser` (`src/data-access/workspace.ts`)
and `listOrganizationsForUser` (`src/data-access/setup.ts`, whose first row is
what `ensureWorkspaceForUser` returns untouched on a returning sign-in).

This supersedes the v1 convention of ordering by the organization's
`createdAt` (oldest workspace first). That tie-break made accepting a team
invitation useless as a landing: the invitee signed in and was resolved back
into their oldest workspace — the defect S-4.

**Context:** v1 assumed one workspace per person, and W-76's resolver rule
existed to keep two screens from disagreeing when the seed gave a person a
second membership. The tie-break it chose — organization age — silently picks
the wrong workspace the moment a real person joins a second one through
W-61's invitation flow. The build owner chose newest-membership-wins as the
S-4 mechanism; a workspace switcher UI is explicitly out of scope (OD-9
guardrail G-3).

**Consequences:** Accepting an invitation lands the person in the invited
workspace on their next sign-in, because the acceptance write is the newest
membership. A returning sign-in "ensures" the newest membership's workspace.
A person who wants to work in their older workspace has no switcher in v1 —
the rule decides where they land, not what they can reach; links into a
specific workspace still work. The tie-break (member id) is arbitrary but
stable, which is what W-76's one-rule requires: both resolvers, and therefore
every screen, agree.

**Revisit when:** A workspace switcher ships, or invitations are scoped so
acceptance can target a workspace other than the person's most recent join.
