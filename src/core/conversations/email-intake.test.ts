/**
 * Pure logic of the email intake (C-1): the unique-violation shape check
 * the insert race relies on.
 */
import { describe, expect, it } from 'vitest';

import { isUniqueViolation } from './email-intake';

describe('isUniqueViolation', () => {
  it('recognizes the Postgres unique-violation class from either driver', () => {
    // postgres-js: the 23505 code sits on the error itself.
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    // PGlite: drizzle wraps the server error; the cause chain carries it.
    expect(isUniqueViolation(new Error('Failed query: insert into "message" ...'))).toBe(false);
    const wrapped = Object.assign(new Error('Failed query: insert into "message" ...'), {
      cause: Object.assign(new Error('duplicate key value violates unique constraint'), {
        code: '23505',
      }),
    });
    expect(isUniqueViolation(wrapped)).toBe(true);
    expect(
      isUniqueViolation({ cause: { message: 'duplicate key value violates unique constraint' } }),
    ).toBe(true);
  });

  it('refuses everything that is not a unique violation', () => {
    expect(isUniqueViolation(new Error('syntax error'))).toBe(false);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation({ code: 23505 })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation('23505')).toBe(false);
  });
});
