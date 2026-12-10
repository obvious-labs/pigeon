# Pigeon build notes

## Learned

### Learned by the fork-boot env work (OD-11 P1a, DB-1/DB-2, 2026-12-10)

- **Sender identity is one env-sourced constant, not a string to copy.** Five send sites carried their own `'Pigeon <hello@trypigeon.app>'` (auth's magic link, team invitations, and three billing emails); a self-hoster's EMAIL_FROM would have followed none of them. All five now read `pigeonSender()` (src/emails/pigeon.tsx) → `getEnv().emailFrom`, validated by `parseEmailFrom` in src/env.ts. New senders: import `pigeonSender`, never hardcode.
- **Optional providers hide, they don't block boot.** The deployed-env guard demanded the Google pair; a fork without it couldn't start at all. Now only BETTER_AUTH_SECRET and RESEND_API_KEY are required on a deploy, `getEnv()` warns once per process about the omission (never per request), and the sign-in screen takes `googleEnabled` from the page. If you add a third optional provider, follow the same three pieces: env field optional, one line in `providerOmissionWarnings`, prop from the page. Note: the join screen's "Join with Google" anchor still renders without the flag — same treatment there is follow-up work.

### Learned by the honest Ask Ami failure + the shared action runner (todo_Vuol0qAp, 2026-12-10)

- **A hand-built `catch` is a copy of the error words, and every copy drifts.** Four screens (onboarding's two steps, the sorting sandbox, the widget) each owned a private try/catch with private failure copy, and the widget's dressed its failure up as a fake Ami bubble in the trail. The fix is one client runner (`src/core/shared/run-action.ts`, `runAction`/`runActionValue`): the action's own envelope passes through untouched, an unexpected throw becomes the one `ACTION_FAILED` sentence beside the control, the raw error goes to `console.error` (never the screen), and a `NEXT_`-digest throw (redirect/notFound) rethrows — a framework control-flow throw is not a failure. When you add a screen, reach for the runner, not a new catch.

### Learned by the person-phase fix (widget handoff package · todo_LIO3GPfX, 2026-12-10)

- **A phase promise made in the widget is only kept if the queue, the chip and the pipeline all read it the same way.** The widget can say "A person will answer here." while the conversation still sits in its sorted hole ("Sent by Ami", absent from the Needs you count, sortable by the catch-up pipeline) — the promise lives in UI copy, the state in five other places. The fix threads one fact (handed off, last outgoing is Ami) through all of them: the visitor handoff moves non-paused leashed chats into Needs a human, the Needs you predicate counts a handed-off thread owed a person's reply, the status chip derives Needs you from the same inputs, the catch-up answerer skips the Needs a human hole outright (Trypigeon runs it at Draft only, which is how Ami drafted for a handoff that had no words), and the widget goes quiet once a person has replied — the person-phase rule must bind after a person's reply, not only at the handoff. A conversation's owner of record is the queue, never the string the visitor last saw.
