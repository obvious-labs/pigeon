/**
 * The Q-10 pin (woc_er7): template copy uses curly apostrophes (U+2019),
 * never the straight U+0027. Instead of pinning strings one by one, this
 * reads the files the checker flagged and fails on any straight
 * apostrophe left in code — comments are stripped so prose may keep its
 * straight marks, and any future template line that regresses fails here.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const FILES = [
  'src/core/shared/error-words.ts',
  'src/core/team/service.ts',
  'src/core/flocks/copy.ts',
  'src/features/flocks/UpdateComposer.tsx',
  'src/db/seed/data.ts',
  'src/db/seed/seed-flock-members.ts',
];

/** Strip block comments, then whole-line and trailing line comments. */
function codeOnly(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.replace(/(^|\s)\/\/.*$/, ''))
    .join('\n');
}

const STRAIGHT_IN_WORDS = /[A-Za-z]'[A-Za-z]/;

describe('Q-10: template copy carries curly apostrophes only (woc_er7)', () => {
  for (const file of FILES) {
    it(`has no straight apostrophe in code: ${file}`, () => {
      const source = readFileSync(path.join(process.cwd(), file), 'utf8');
      const matches = codeOnly(source).match(STRAIGHT_IN_WORDS) ?? [];
      expect(matches, `${file} carries a straight apostrophe: ${matches.join(', ')}`).toEqual([]);
    });
  }
});
