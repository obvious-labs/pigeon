/**
 * Pins the redaction pass (issue #333) against naughty-strings-class
 * inputs: the secret shapes a customer pastes into a message must leave as
 * typed placeholders, and ordinary prose — order numbers, phone numbers,
 * dates, email addresses, code — must pass through byte-identical.
 */
import { describe, expect, it } from 'vitest';

import { REDACTION_PLACEHOLDERS, luhnValid, redactSensitiveText } from './redact';

describe('redactSensitiveText', () => {
  it('replaces vendor API keys with the typed placeholder', () => {
    const cases: Array<[string, string]> = [
      ['my key is sk-ant-api03-4f8a2b6c9d1e7f3a5b8c2d6e9f1a4b7c2d8e5f3a', 'openai key'],
      ['sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEfGh', 'project key'],
      ['use sk-9f8e7d6c5b4a321fedcba9876543210abcdef9f8', 'classic key'],
      ['AKIAIOSFODNN7EXAMPLE pasted', 'aws id'],
      ['token ghp_0123456789abcdefABCDEF0123456789abcd', 'github classic'],
      ['github_pat_11AAAAAAA0AAAAAAAA_0aA1bB2cC3dD4eE5fF6gG7hH8iI9jJ', 'github fine-grained'],
      ['xoxb-123456789-123456789-AbCdEfGhIjKl', 'slack bot'],
      ['key AIzaSyA0aB1cD2eF3gH4iJ5kL6mN7oP8qR9sT0u', 'google'],
      ['glpat-0123456789abcdefABCDEF', 'gitlab'],
      ['npm_012345678901234567890123456789012345', 'npm'],
    ];
    for (const [text, label] of cases) {
      const out = redactSensitiveText(text);
      expect(out, label).toContain(REDACTION_PLACEHOLDERS.apiKey);
      expect(out, label).not.toMatch(/sk-|AKIA|ghp_|xoxb-|AIza|glpat-|npm_|github_pat_/);
    }
  });

  it('replaces bearer tokens and JWTs with the access-token placeholder', () => {
    const bearer = redactSensitiveText(
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    );
    expect(bearer).toBe(`Authorization: ${REDACTION_PLACEHOLDERS.accessToken}`);

    const jwt = redactSensitiveText(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
    );
    expect(jwt).toBe(REDACTION_PLACEHOLDERS.accessToken);
  });

  it('replaces connection URLs with embedded credentials and keeps the sentence period', () => {
    expect(
      redactSensitiveText('our database is postgres://admin:hunter2@db.internal.example:5432/app.'),
    ).toBe(`our database is ${REDACTION_PLACEHOLDERS.credentialLink}.`);
    expect(redactSensitiveText('sign in at https://user:secret@example.com/console')).toBe(
      `sign in at ${REDACTION_PLACEHOLDERS.credentialLink}`,
    );
  });

  it('replaces labeled secrets in the assignment shape, keeping the label', () => {
    expect(redactSensitiveText('STRIPE_SECRET: sk_live_9a8b7c6d5e4f3a2b1c0d')).toBe(
      `STRIPE_SECRET: ${REDACTION_PLACEHOLDERS.apiKey}`,
    );
    expect(redactSensitiveText('password = "correct horse battery"')).toBe(
      `password = ${REDACTION_PLACEHOLDERS.password}`,
    );
  });

  it('replaces card-like numbers only when they pass the Luhn check', () => {
    expect(redactSensitiveText('my card is 4111 1111 1111 1111')).toBe(
      `my card is ${REDACTION_PLACEHOLDERS.cardNumber}`,
    );
    expect(redactSensitiveText('charge 5555-5555-5555-4444 again')).toBe(
      `charge ${REDACTION_PLACEHOLDERS.cardNumber} again`,
    );
    // 13 and 19 digits, the shortest and longest real card lengths.
    expect(redactSensitiveText('4222222222222')).toBe(REDACTION_PLACEHOLDERS.cardNumber);
    expect(redactSensitiveText('6011111111111117117')).toBe(REDACTION_PLACEHOLDERS.cardNumber);
  });

  it('keeps numbers that look long but are not cards', () => {
    // Fails Luhn, and invoice ids stay as written.
    expect(redactSensitiveText('invoice 4111 1111 1111 1112')).toBe('invoice 4111 1111 1111 1112');
    expect(redactSensitiveText('order 12345678901234567 came in')).toBe(
      'order 12345678901234567 came in',
    );
    // Phone numbers are too short to be a card run at all.
    expect(redactSensitiveText('call 555 123 4567')).toBe('call 555 123 4567');
  });

  it('replaces the government-ID shape', () => {
    expect(redactSensitiveText('my SSN is 123-45-6789')).toBe(
      `my SSN is ${REDACTION_PLACEHOLDERS.governmentId}`,
    );
  });

  it('leaves ordinary words, dates and addresses untouched', () => {
    const plain =
      'Hi, my invoice 2026011 arrived. Yesterday I emailed billing@example.com about the ' +
      'refund, and tomorrow I will call 555 123 4567. The date is 2026-12-11.';
    expect(redactSensitiveText(plain)).toBe(plain);
    expect(redactSensitiveText('the secret recipe')).toBe('the secret recipe');
    expect(redactSensitiveText('token = short')).toBe('token = short');
  });

  it('is idempotent: a second pass changes nothing', () => {
    const once = redactSensitiveText(
      'key sk-ant-api03-4f8a2b6c9d1e7f3a5b8c2d6e9f1a4b7c2d8e5f3a and 4111 1111 1111 1111',
    );
    expect(redactSensitiveText(once)).toBe(once);
  });

  it('catches several secrets in one message', () => {
    const out = redactSensitiveText(
      'creds: postgres://u:p@host/db, api_key: sk-ant-api03-4f8a2b6c9d1e7f3a5b8c2d6e9f1a4b7c2d8e5f3a, card 4111 1111 1111 1111',
    );
    expect(out).toContain(REDACTION_PLACEHOLDERS.credentialLink);
    expect(out).toContain(REDACTION_PLACEHOLDERS.apiKey);
    expect(out).toContain(REDACTION_PLACEHOLDERS.cardNumber);
    expect(out).not.toMatch(/postgres:\/\/|sk-ant-|4111/);
  });
});

describe('luhnValid', () => {
  it('accepts the test card and rejects a one-digit change', () => {
    expect(luhnValid('4111111111111111')).toBe(true);
    expect(luhnValid('4111111111111112')).toBe(false);
  });
});
