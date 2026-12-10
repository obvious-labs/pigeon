# Pigeon build notes

## Learned

### Learned by the honest Ask Ami failure + the shared action runner (todo_Vuol0qAp, 2026-12-10)

- **A hand-built `catch` is a copy of the error words, and every copy drifts.** Four screens (onboarding's two steps, the sorting sandbox, the widget) each owned a private try/catch with private failure copy, and the widget's dressed its failure up as a fake Ami bubble in the trail. The fix is one client runner (`src/core/shared/run-action.ts`, `runAction`/`runActionValue`): the action's own envelope passes through untouched, an unexpected throw becomes the one `ACTION_FAILED` sentence beside the control, the raw error goes to `console.error` (never the screen), and a `NEXT_`-digest throw (redirect/notFound) rethrows — a framework control-flow throw is not a failure. When you add a screen, reach for the runner, not a new catch.

### Learned by the person-phase fix (widget handoff package · todo_LIO3GPfX, 2026-12-10)

- **A phase promise made in the widget is only kept if the queue, the chip and the pipeline all read it the same way.** The widget can say "A person will answer here." while the conversation still sits in its sorted hole ("Sent by Ami", absent from the Needs you count, sortable by the catch-up pipeline) — the promise lives in UI copy, the state in five other places. The fix threads one fact (handed off, last outgoing is Ami) through all of them: the visitor handoff moves non-paused leashed chats into Needs a human, the Needs you predicate counts a handed-off thread owed a person's reply, the status chip derives Needs you from the same inputs, the catch-up answerer skips the Needs a human hole outright (Trypigeon runs it at Draft only, which is how Ami drafted for a handoff that had no words), and the widget goes quiet once a person has replied — the person-phase rule must bind after a person's reply, not only at the handoff. A conversation's owner of record is the queue, never the string the visitor last saw.

### Learned by the chat W-29 handoff work (AL-3/amendments 2-4 · todo_79i4B1Zf, 2026-12-10)

- **A gate belongs with the other gates, and its reason names itself.** The chat Send path first grew a standalone W-29 block that moved the thread and wrote a note but skipped the holding line — the visitor got silence and the copy was generic. Folding the deterministic matcher into `replyWithinLeash`'s gated set routes it through `fileHoldingReply` (message, move, note, activity in one place), and the rule's own `HandoffReason` rides along as an override so the chip and the note carry "Prices and contracts always go to a person" instead of a manufactured step-back. Separately: chat's send-alone path must not write a `sent` draft — `ami_draft_sent_unique` (W-32) reserves that row for the dispatch pipeline, so decision-record parity for a chat send is the send-dispatch task's (todo_MS0BdZ0F), not the chat edge's.
