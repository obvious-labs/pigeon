# Pigeon build notes

## Learned

### Learned by the honest Ask Ami failure + the shared action runner (todo_Vuol0qAp, 2026-12-10)

- **A hand-built `catch` is a copy of the error words, and every copy drifts.** Four screens (onboarding's two steps, the sorting sandbox, the widget) each owned a private try/catch with private failure copy, and the widget's dressed its failure up as a fake Ami bubble in the trail. The fix is one client runner (`src/core/shared/run-action.ts`, `runAction`/`runActionValue`): the action's own envelope passes through untouched, an unexpected throw becomes the one `ACTION_FAILED` sentence beside the control, the raw error goes to `console.error` (never the screen), and a `NEXT_`-digest throw (redirect/notFound) rethrows — a framework control-flow throw is not a failure. When you add a screen, reach for the runner, not a new catch.
