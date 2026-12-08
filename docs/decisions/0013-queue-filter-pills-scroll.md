# 0013: queue filter pills scroll in one row, never wrap

**Status:** accepted December 8, 2026, decided by build owner Ashley Tomblin via chat.

**Context:** The prototype's `.pg-queue-pills` rule wrapped the show filters onto a second line when the queue column was narrow; the orphaned Done pill was never a deliberate design, and the build owner saw it and rejected it.

**Decision:** The queue's filter pill row (fieldset.pg-queue-pills in the conversation-list pattern) renders as a single horizontal row that never wraps. When the pills do not fit, the row scrolls horizontally with clean momentum scrolling and a hidden scrollbar. An edge fade on the trailing side is the scroll affordance (the conversation-list pattern toggles the fade from scroll position; the prototype draws the static trailing fade). The row stays keyboard reachable: focusing a pill scrolls it into view, and a vertical mouse wheel keeps scrolling the page instead of being trapped into horizontal scrolling.

**Consequences:** Both the desktop 320px queue column and the 390px phone queue show every filter within one row's reach, at the cost of a scroll. Pattern and prototype agree (design/prototypes/answer.html carries the same rule); the pattern's fade is dynamic, the prototype's is static.

**Confirmation:** The pattern, prototype and stories each render one scrollable pill row at 390px and inside the 320px desktop queue column; verified in the rendered Storybook build for PR #12.

**Revisit when:** A queue design needs more filters than one row can meaningfully hold, in which case the build owner revisits the filter set rather than the row rule.
