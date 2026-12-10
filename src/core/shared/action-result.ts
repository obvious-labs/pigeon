/**
 * The one server-action result (OD4-09): every action that hands an outcome
 * back to the client returns this envelope, so the edge contract has one
 * shape instead of one per screen. Success carries the action's data, plus
 * an optional navigation URL (the wizard's whole-page moves) or notice
 * (the connectors' status line); failure carries one error line the
 * dialog or banner draws.
 */
export type ActionResult<T> =
  { ok: true; data: T; url?: string; notice?: string } | { ok: false; error: string };

/** A succeeded action carrying `data` (and any navigation or notice). */
export function actionOk<T>(
  data: T,
  extra: { url?: string; notice?: string } = {},
): ActionResult<T> {
  return { ok: true, data, ...extra };
}

/** A refused action. `ActionResult<never>` fits every action's return type. */
export function actionFail(error: string): ActionResult<never> {
  return { ok: false, error };
}

/**
 * The words a malformed action input comes back with (OD10-10): the edge's
 * Zod schema refused the payload, so the client's dialog draws one honest
 * sentence instead of a thrown 500. Unreachable from the app's own client —
 * it is the contract a hand-forged request hits.
 */
/** The one refusal sentence for input that fails its Zod parse (OD10-10). */
const ACTION_INPUT_ERROR = 'That request could not be read. Refresh the page and try again.';

/** A refused action whose input failed its Zod schema. */
export function actionInputFail(): ActionResult<never> {
  return actionFail(ACTION_INPUT_ERROR);
}

/**
 * The logged refusal (AL-11, Dec 10 audit): every handled failure leaves one
 * warning line in the server log — the owner's failed Gmail connect left no
 * entry in Vercel, so the failure was invisible twice over (the person saw
 * nothing usable and the log said nothing either). New failures that go
 * through this helper are logged by default.
 *
 * The line carries a stable event, a stable reason code and the workspace
 * id — never the refusal sentence and never any user input: the sentences
 * name addresses (the wrong-account refusal names two), and a log line is
 * copied into tickets. Shape:
 *
 *     action refused: event=gmail_consent reason=address_taken org=org-x
 */
export function actionFailLogged(
  error: string,
  detail: { event: string; reason: string; organizationId?: string },
): ActionResult<never> {
  const org = detail.organizationId ? ` org=${detail.organizationId}` : '';
  console.warn(`action refused: event=${detail.event} reason=${detail.reason}${org}`);
  return actionFail(error);
}
