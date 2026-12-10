/**
 * The built-in pigeonhole keys (A-1): the setup write path, the seed, and
 * the pipeline's lookups must agree on the hyphenated canonical form. Only
 * the demo workspace worked when they disagreed — a real workspace's
 * visitor chats never found their how-to or needs-a-human holes.
 */
import { describe, expect, it } from 'vitest';

import { BUILTIN_PIGEONHOLES, builtinPigeonholeNameKey } from './builtin-pigeonholes';
import { PIGEONHOLES } from '@/db/seed/data';

/** The lookups the Ami pipeline hardcodes (visitor.ts, W-34, C-8). */
const PIPELINE_KEYS = ['how-to', 'needs-a-human'] as const;

describe('built-in pigeonhole keys (A-1)', () => {
  it('writes hyphenated keys — the form the pipeline and queue URLs look up', () => {
    for (const hole of BUILTIN_PIGEONHOLES) {
      const written = builtinPigeonholeNameKey(hole.key);
      expect(written).not.toMatch(/_/);
      expect(written).toBe(hole.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    }
  });

  it('carries the keys the Ami pipeline hardcodes', () => {
    const writtenKeys = BUILTIN_PIGEONHOLES.map((hole) => builtinPigeonholeNameKey(hole.key));
    for (const key of PIPELINE_KEYS) {
      expect(writtenKeys).toContain(key);
    }
  });

  it('keeps the seed demo workspace writing the same key set', () => {
    // The seed stores underscore identifiers (seedWorkspace.ts hyphenates
    // them on write); the derived nameKey set must equal the builtins so
    // the demo workspace and real workspaces stay on one canonical form.
    expect(PIGEONHOLES.map((hole) => hole.key.replace(/_/g, '-')).sort()).toEqual(
      BUILTIN_PIGEONHOLES.map((hole) => builtinPigeonholeNameKey(hole.key)).sort(),
    );
  });
});
