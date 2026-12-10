import { describe, expect, it } from 'vitest';

import { AMI_COPY, sortDetailLine } from './copy';

/**
 * Q-10: template copy uses the curly apostrophe (U+2019), never the straight
 * one (U+0027). These pin the two labels the checker walks flagged.
 */
describe('AMI_COPY apostrophes', () => {
  it('heads the draft card with a curly apostrophe (Q-10)', () => {
    expect(AMI_COPY.draftHeading).toBe('Ami\u2019s draft');
    expect(AMI_COPY.draftHeading).not.toContain("'");
  });

  it('labels the Who\u2019s-on-it rows with a curly apostrophe (Q-10)', () => {
    expect(AMI_COPY.whosOnItLabel).toBe('Who\u2019s on it');
    expect(AMI_COPY.whosOnItLabel).not.toContain("'");
  });

  it('keeps the taken-over line\u2019s curly apostrophes (Q-10)', () => {
    expect(AMI_COPY.takenOverLine(null)).toBe('You took this one. Ami\u2019s draft is set aside.');
    expect(AMI_COPY.takenOverLine(58)).toBe(
      'You took this one. Ami\u2019s draft and the $58.00 refund are set aside.',
    );
  });
});

/**
 * #281's fix, both branches: the sort line speaks the destination hole's
 * NAME (the 11:20 PM retest found a raw UUID there); a hole that vanished
 * between the model's choice and the write reads as honest words.
 */
describe('sortDetailLine (#281)', () => {
  it('names the resolved pigeonhole, never its raw id', () => {
    expect(sortDetailLine('How-to', 95)).toBe('Sorted into How-to, 95% sure.');
  });

  it('falls back to honest words for a deleted pigeonhole', () => {
    expect(sortDetailLine(null, 95)).toBe('Sorted into a deleted pigeonhole, 95% sure.');
  });
});
