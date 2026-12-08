# 0012: Public-site verification mechanisms (P-2) and checker widths

**Status:** accepted - December 8, 2026, decided by the lead agent (easy to undo; build owner may veto on return).

**Context:** The first independent T1 check (deployed main 3381d4d) reported: (a) no fault mechanism exists for P-2, "the home page loads in full even when the app's database and every connected service are down" - decision 0010's verification plan covers only AI-model and connector faults; (b) the check brief said desktop 1440 px while 0010 pinned 1280 px.

**Drivers:** P-2 must be walkable by a checker; all checkers' evidence must compare.

**Decision:**
1. **P-2 mechanism:** the public (site) route group must have no database or session dependency at all - the fix for the shell-leak finding removes the signed-in shell from public pages, so a P-2 check deploys a preview with an unreachable DATABASE_URL and shows the public pages still render in full. The shell-leak fix package proves this dependency boundary as part of its done-when; the T1 re-check walks P-2 on that preview. No new product fault switch is built.
2. **Checker widths:** desktop = 1440 px (the T1 evidence baseline and the prototypes' capture width), phone = 390 px. This supersedes 0010's 1280 px where they conflict; later checkers walk 1440/390.

**Consequences:** P-2 becomes walkable without building a fault switch; existing T1 evidence (1440 px) stays valid and comparable.

**Confirmation:** the shell-leak PR documents the rendered DOM showing no session/DB fetch on public pages; the T1 re-check records P-2 verified against a broken-DATABASE_URL preview.

**Revisit when:** a criterion needs a data-backed public page, or signed-in users' sessions appear on public pages.

**Revisited December 8, 2026 (P-3):** the signed-in site header arrives. The home page reads the session cookie's presence only, through `hasSessionHeaders` (T2a), never the database - a page renders in full with an unreachable DATABASE_URL exactly as before, and the doc pages (changelog, privacy, terms) stay fully session-free because the prototype draws them identical signed in or out. P-2's mechanism is unchanged.
