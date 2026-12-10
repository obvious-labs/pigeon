# 0024: Open-source Phase 0 — license, free tier, history, contacts, versioning, contributor terms

**Status:** accepted 2026-12-10 (build owner decisions, TODO 0.1/0.2/0.6/0.7/0.8).
Decision 3 (full history) is accepted **conditional on TODO 1.10** — a clean secret
scan before the history is published.

**Context:** Pigeon is preparing an open-source edition. These six decisions fix
the hard-to-undo parts of that move so the later preparation work (docs, branch
hygiene, launch) can proceed against stable ground rules. They were made by the
build owner and recorded here verbatim so contributors and future decisions can
cite them.

**Drivers:** The project wants self-hosters to run it freely, wants the hosted
offering to remain sustainable, and wants contribution to be frictionless at
launch. Choices that would be hard to reverse once outside contributions and
published history exist — the license, the contributor terms, and whether the
full Git history is published — are fixed now; reversible operational choices
are marked for revisit.

**Decision:**

1. **License: AGPL-3.0.** The repo is licensed under the GNU Affero General
   Public License, Version 3 (the full standard text is in `LICENSE`, copyright
   "Pigeon contributors").
2. **Free tier:** hosted usage includes 100 conversations/month on Pigeon's own
   model, resetting monthly; usage is unlimited with a customer's own AI key;
   seats are unlimited. Self-hosted is free with no limits.
3. **Full history: published only if the secret scan is clean.** The Git history
   ships with the open-source repo on the condition that TODO 1.10's secret scan
   finds no secrets; if the scan is not clean, history is not published as-is and
   this decision is revisited (scrub or fresh-start options).
4. **Contacts: ashley@obvious.ai for both security and conduct.** The owner
   explicitly accepted being the single point of contact for both reports at
   launch.
5. **Versioning: track main for launch.** Users install and track `main`; no
   tagged releases at launch.
6. **Contributor terms: plain inbound = outbound.** Contributions are licensed
   under the repo's AGPL-3.0 without any additional agreement, copyright
   assignment, or DCO/CLA step.

**Consequences:** The codebase is copyleft-protected for networked use (AGPL's
Section 13), which closes the hosted-competition loophole the GPL leaves open.
No CLA machinery needs to be built or operated. Launch requires no release
tooling. The costs: no per-workspace access control below the repo license, and
no version pins for self-hosters until tagging is introduced. The hosted free
tier caps usage on Pigeon's model, steering heavy usage toward bring-your-own-key
rather than metered billing.

**Confirmation:** A `pnpm check` run at the merge commit of this PR confirms the
record and `LICENSE` land without touching app behavior. TODO 1.10's secret scan
is the confirming evidence for decision 3 and is tracked separately.

**Revisit when:**
- Decision 1: when a relicensing or corporate-contributor need appears (see
  decision 6).
- Decision 3: if TODO 1.10's secret scan is not clean, or when a scrub decision
  is made.
- Decision 4: when a security-incident load justifies a second contact or a
  dedicated security address.
- Decision 5: when self-hosters need tagged releases to pin upgrades.
- Decision 6: when relicensing, a corporate contributor, or a foundation
  transfer requires a CLA or explicit copyright grant.
