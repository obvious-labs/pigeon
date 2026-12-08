import { describe, expect, it } from 'vitest';

import {
  fingerprintFromText,
  fingerprintsMatch,
  isHunchWorthy,
  HUNCH_MIN_CUSTOMERS,
} from './fingerprint';

describe('fingerprintFromText', () => {
  it('is order- and duplicate-insensitive', () => {
    const a = fingerprintFromText('paste broken, paste broken');
    const b = fingerprintFromText('broken paste');
    expect(a).toBe(b);
  });

  it('keeps numbers, which mean something', () => {
    const a = fingerprintFromText('issue #212 is stuck');
    const b = fingerprintFromText('issue #213 is stuck');
    expect(a).not.toBe(b);
  });

  it('returns an empty fingerprint for stop words only', () => {
    expect(fingerprintFromText('Can you do it?')).toBe('');
  });
});

describe('fingerprintsMatch', () => {
  it('matches when one side is a subset of the other', () => {
    const short = fingerprintFromText("can't paste images");
    const long = fingerprintFromText('paste images in the new editor');
    expect(fingerprintsMatch(short, long)).toBe(true);
  });

  it('does not match different problems', () => {
    const a = fingerprintFromText('export to CSV fails on Safari');
    const b = fingerprintFromText('dark mode, please');
    expect(fingerprintsMatch(a, b)).toBe(false);
  });

  it('never matches an empty fingerprint', () => {
    expect(fingerprintsMatch('', fingerprintFromText('paste broken'))).toBe(false);
    expect(fingerprintsMatch(fingerprintFromText('paste broken'), '')).toBe(false);
  });
});

describe('isHunchWorthy', () => {
  it('needs three different customers', () => {
    expect(isHunchWorthy(2)).toBe(false);
    expect(isHunchWorthy(HUNCH_MIN_CUSTOMERS)).toBe(true);
    expect(isHunchWorthy(41)).toBe(true);
  });
});
