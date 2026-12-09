/**
 * Setup's input validation (W-7): a malformed support address is refused
 * with the criteria's exact words, before Google is ever opened.
 */

export const SUPPORT_ADDRESS_ERROR = 'Enter an email address, like name@example.com';

/**
 * Deliberately plain: one @, a non-empty local part, a domain with at least
 * one dot. The consent screen and Google itself re-check the rest.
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
