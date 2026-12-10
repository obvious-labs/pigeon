/**
 * The one client runner for server actions (woc_er5): a screen calls its
 * action through here, and an unexpected throw becomes the one
 * beside-the-control sentence — never raw error text, never the page
 * boundary. The hand-built try/catch copies (onboarding's two steps, the
 * sorting sandbox, the widget, the answer area) used to own this; they
 * call the helper instead.
 */
import { actionOk, type ActionResult } from './action-result';
import { ACTION_FAILED } from './error-words';

/**
 * A framework control-flow throw is not a failure: redirect() (and
 * notFound()) throw inside server actions on purpose, and the router
 * handles them. Anything carrying a NEXT_ digest rides through untouched.
 */
function isFrameworkControlFlow(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    String((error as { digest: unknown }).digest).startsWith('NEXT_')
  );
}

/** The one failure shape an unexpected throw becomes (woc_er5). */
function thrownFailure(error: unknown): { ok: false; error: string } {
  // The raw error goes to the console first (build-lessons: a catch that
  // swallows the message hides the bug); the screen gets only the words.
  console.error('The action did not go through.', error);
  return { ok: false, error: ACTION_FAILED.words };
}

/**
 * Run one action that already returns a result envelope (the ActionResult
 * shape, or a refusal union with extra fields like notConnected): the
 * envelope passes through untouched (the server's own refusal words are
 * the product's); only an unexpected throw is rewritten. The thrown
 * envelope is built as the caller's own failure shape — every action's
 * ok:false member carries the one error string — so the caller's narrowing
 * keeps working.
 */
export async function runAction<R extends { ok: boolean }>(run: () => Promise<R>): Promise<R> {
  try {
    return await run();
  } catch (error) {
    if (isFrameworkControlFlow(error)) throw error;
    // The one contained cast: the caller's failure member is { ok: false;
    // error: string } plus its own fields, which a thrown failure never
    // fills — the screen reads only the error words.
    return thrownFailure(error) as unknown as R;
  }
}

/**
 * Run one call whose success is a plain value (the sorting sandbox's
 * verdict, the widget's chat state): the value rides back as the
 * envelope's data, and an unexpected throw becomes the same one sentence.
 */
export async function runActionValue<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return actionOk(await run());
  } catch (error) {
    if (isFrameworkControlFlow(error)) throw error;
    return thrownFailure(error);
  }
}
