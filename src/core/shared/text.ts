/**
 * Layer-neutral text helpers: small pure transforms and the shared email
 * validator, so every layer refuses a malformed address with the same
 * sentence instead of a regex of its own.
 */

/** The sentence W-3 and W-7 both use for a malformed address. */
export const SUPPORT_ADDRESS_ERROR = 'Enter an email address, like name@example.com';

/**
 * The setup flow's fixed failure sentences: what a person reads
 * when the thing behind the card fails. The raw error — a provider status
 * line, a driver message — goes to the server log, never into `?error=` or
 * an ActionResult.
 */

/** Step 1's consent callback, when the Google round-trip fails. */
export const GMAIL_CONSENT_ERROR = 'The connection did not complete. Try again.';

/** Step 2's on-demand read, when the mailbox fetch or the Ami sort fails. */
export const SETUP_READ_ERROR = 'The read could not run. Try again.';

/** Step 1's past-mail preview, when the mailbox fetch fails. */
export const MAIL_PREVIEW_ERROR = 'Your recent messages could not be read.';

/**
 * The create-or-join field's gate (S-3): a blank or overlong workspace
 * name is refused with the field's own sentence, before any write. The
 * same words answer from the server action, so a stale screen and a
 * hand-forged request draw the identical line.
 */
export const WORKSPACE_NAME_ERROR = 'Enter a workspace name of up to 60 characters.';

/**
 * Deliberately plain: one @, a non-empty local part, a domain with at least
 * one dot. The consent screen and the provider itself re-check the rest.
 */
export function isValidSupportAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/**
 * The sign-in form's gate (W-3's journey): a malformed address is refused
 * client-side, before any send is attempted, with the same sentence the
 * setup flow uses (W-7's words). Valid addresses (and only they) pass.
 */
export function signInAddressError(value: string): string | undefined {
  return isValidSupportAddress(value) ? undefined : SUPPORT_ADDRESS_ERROR;
}

/** Uppercases a word's first letter; the empty string stays empty. */
export function capitalize(word: string): string {
  if (word === '') return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}
