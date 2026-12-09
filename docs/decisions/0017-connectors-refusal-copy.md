# 0017: The connectors page's deployed-environment refusal copy

**Status:** accepted 2026-12-09 (Ashley Tomblin (build owner), OD-8, blueprint art_YCvWB7N2)
**Decision:** When a connect flow refuses on a deployed environment (decision 0016), the card's notice says exactly:

- Slack: "Slack is not configured in this environment yet."
- Notion: "Notion is not available in this environment yet."

The lines live in `src/core/connectors/copy.ts` as `SLACK_NOT_CONFIGURED_COPY` and `NOTION_NOT_AVAILABLE_COPY`, so tests and the copy check read the same words that render (Q-4).

**Context:** The connect prototype draws no not-configured state (searched: zero hits in `design/prototypes/connect.html`), so there was no prototype copy to draw. The owner accepted this wording in the OD-8 blueprint so the build was not blocked on a prototype edit; the alternative, adding the state to the prototype first, was declined for now.
**Drivers:** od8-1, od8-8; the failure-notice pattern the page already uses ("Slack could not be connected just now. Try again from its card.").
**Confirmation:** The refusal tests assert the exact strings, and the Q-5/Q-10 copy check walks the rendered refusal screens.
**Consequences:** Two sentences of product copy exist outside the prototypes, like the Gmail restricted-scope disclosure before them (see BUILD-NOTES, T1, Dec 8). Reconcile when the prototype next gains the state.
**Revisit when:** The connect prototype adds a not-configured state (then the built screen draws the prototype's words instead).
