import { describe, expect, it } from 'vitest';

import {
  ERASE_CUSTOMER_CONFIRM,
  ERASE_CUSTOMER_MISMATCH,
  customerNameMatches,
  eraseCustomerFieldLabel,
  eraseCustomerTitle,
  eraseCustomerWords,
} from './erasure';

/**
 * The erasure copy and the confirmation gate's pure pieces (issue #332).
 * The words are the design's; the tests pin them word for word, the way
 * the security events' copy tests do.
 */
describe('customer erasure copy', () => {
  it('titles the dialog with the customer name', () => {
    expect(eraseCustomerTitle('Nell Abara')).toBe('Erase Nell Abara?');
  });

  it('says what goes, what does not, and the one way out', () => {
    const words = eraseCustomerWords('Nell Abara', 3);
    expect(words).toContain('permanently erases');
    expect(words).toContain('Nell Abara');
    expect(words).toContain('(3 in all)');
    expect(words).toContain('Their account with your product is not touched');
    expect(words).toContain('nothing is sent to them');
    expect(words).toContain('There is no way back.');
  });

  it('reads naturally for a customer with one conversation', () => {
    expect(eraseCustomerWords('Nell Abara', 1)).toContain(
      'the 1 conversation Nell Abara has had with this workspace',
    );
  });

  it('labels the field with the typed-name instruction', () => {
    expect(eraseCustomerFieldLabel('Nell Abara')).toBe('Type "Nell Abara" to confirm');
  });

  it('names the confirm button and the mismatch refusal', () => {
    expect(ERASE_CUSTOMER_CONFIRM).toBe('Erase everything');
    expect(ERASE_CUSTOMER_MISMATCH).toBe('The name does not match. Nothing was erased.');
  });
});

describe('customerNameMatches', () => {
  it('accepts the exact name', () => {
    expect(customerNameMatches('Nell Abara', 'Nell Abara')).toBe(true);
  });

  it('forgives a stray space around a paste, nothing else', () => {
    expect(customerNameMatches('  Nell Abara  ', 'Nell Abara')).toBe(true);
  });

  it('refuses a case difference', () => {
    expect(customerNameMatches('nell abara', 'Nell Abara')).toBe(false);
  });

  it('refuses anything else', () => {
    expect(customerNameMatches('Nell', 'Nell Abara')).toBe(false);
    expect(customerNameMatches('', 'Nell Abara')).toBe(false);
  });
});
