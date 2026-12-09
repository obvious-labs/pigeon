/**
 * Layer-neutral text helpers: small pure transforms and the shared email
 * validator, so every layer refuses a malformed address with the same
 * sentence instead of a regex of its own.
 */

/** The sentence W-3 and W-7 both use for a malformed address. */
export const SUPPORT_ADDRESS_ERROR = 'Enter an email address, like name@example.com';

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
