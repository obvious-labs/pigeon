/**
 * Unit tests for the raw-result normalizer truncateAll uses: the two
 * drivers' `db.execute` shapes (PGlite wraps rows, postgres-js does not)
 * and the loud failure on anything else.
 */
import { describe, expect, test } from 'vitest';

import { rowsOf } from './seedWorkspace';

describe('rowsOf', () => {
  test('accepts the postgres-js shape: the row array itself', () => {
    expect(rowsOf<{ tablename: string }>([{ tablename: 'conversation' }])).toEqual([
      { tablename: 'conversation' },
    ]);
  });

  test('accepts the PGlite shape: rows wrapped in an object', () => {
    expect(rowsOf<{ tablename: string }>({ rows: [{ tablename: 'flock' }] })).toEqual([
      { tablename: 'flock' },
    ]);
  });

  test('accepts an empty result from either shape', () => {
    expect(rowsOf([])).toEqual([]);
    expect(rowsOf({ rows: [] })).toEqual([]);
  });

  test('fails loudly on an unrecognized shape instead of truncating nothing', () => {
    expect(() => rowsOf(undefined)).toThrow('unrecognized result shape');
    expect(() => rowsOf({})).toThrow('unrecognized result shape');
    expect(() => rowsOf({ rows: 'not-a-list' })).toThrow('unrecognized result shape');
  });
});
