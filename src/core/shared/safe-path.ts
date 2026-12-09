/**
 * The `next`-parameter guard (S-5): the one validator for the landing paths
 * the sign-in surfaces accept. A safe value is a same-site path that starts
 * with exactly one slash. Scheme-relative values ("//host/path") and the
 * backslash forms ("/\host", "\\host") are browser-equivalent to a URL on
 * another origin, so anything else falls back to /inbox/all — the app's own
 * canonical landing path.
 */

/** The landing path every refused `next` value falls back to. */
const DEFAULT_NEXT_PATH = '/inbox/all';

/** A single leading slash, no second one, and no backslash anywhere. */
const SAFE_NEXT_PATTERN = /^\/(?![/\\])[^\\]*$/;

export function safeNextPath(next: string | undefined | null): string {
  if (!next || !SAFE_NEXT_PATTERN.test(next)) {
    return DEFAULT_NEXT_PATH;
  }
  return next;
}
