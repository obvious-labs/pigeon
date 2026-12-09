import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  capitalize,
  isValidSupportAddress,
  signInAddressError,
  SUPPORT_ADDRESS_ERROR,
} from './text';

describe('isValidSupportAddress (W-7: a malformed support address is refused)', () => {
  it('accepts well-formed addresses and trims padding', () => {
    expect(isValidSupportAddress('wren.castellanos@birdseed.example')).toBe(true);
    expect(isValidSupportAddress('  wren@birdseed.example  ')).toBe(true);
  });

  it('refuses an address without an @, domain dot, or local part', () => {
    expect(isValidSupportAddress('wren.castellanos')).toBe(false);
    expect(isValidSupportAddress('wren@birdseed')).toBe(false);
    expect(isValidSupportAddress('')).toBe(false);
    expect(isValidSupportAddress('   ')).toBe(false);
  });
});

describe('signInAddressError (W-3: a malformed address is refused before any send)', () => {
  it('refuses an address without an @ with the prototype\u2019s sentence', () => {
    expect(signInAddressError('wren.castellanos')).toBe(SUPPORT_ADDRESS_ERROR);
  });

  it('refuses an address without a domain dot with the same sentence', () => {
    expect(signInAddressError('wren@birdseed')).toBe(SUPPORT_ADDRESS_ERROR);
  });

  it('refuses the empty and whitespace-only cases with the same sentence', () => {
    expect(signInAddressError('')).toBe(SUPPORT_ADDRESS_ERROR);
    expect(signInAddressError('   ')).toBe(SUPPORT_ADDRESS_ERROR);
  });

  it('passes a well-formed address without an error', () => {
    expect(signInAddressError('wren.castellanos@birdseed.example')).toBeUndefined();
  });

  it('the sentence is the same words W-7\u2019s setup flow uses', () => {
    expect(SUPPORT_ADDRESS_ERROR).toBe('Enter an email address, like name@example.com');
  });

  it('the sign-in screen gates the send on the gate, before the magic-link call', () => {
    // Wiring guard: the gate must run client-side before authClient's call,
    // or a malformed address still renders "Check your email" with no email
    // sent (the bug this guards).
    const source = readFileSync(
      new URL('../../app/(auth)/sign-in/sign-in-screen.tsx', import.meta.url),
      'utf8',
    );
    const gate = source.indexOf('signInAddressError(email)');
    const send = source.indexOf('authClient.signIn.magicLink');
    expect(gate).toBeGreaterThan(-1);
    expect(send).toBeGreaterThan(gate);
  });
});

describe('capitalize', () => {
  it('uppercases the first letter and leaves the rest alone', () => {
    expect(capitalize('wren')).toBe('Wren');
    expect(capitalize('castellanos-smith')).toBe('Castellanos-smith');
  });

  it('keeps the empty string empty', () => {
    expect(capitalize('')).toBe('');
  });
});
