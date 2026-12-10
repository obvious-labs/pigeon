/**
 * The chat subject derivation (the Dec 9 sweep, D-11/D-15): the stored
 * subject keeps the first message's whole first line up to 120 characters,
 * so the conversation screen's H1 can show it without a mid-thought cut
 * while the list keeps its own truncation.
 */
import { describe, expect, it } from 'vitest';

import { CHAT_SUBJECT_MAX, chatSubjectFromText } from './subject';

describe('chatSubjectFromText (D-15)', () => {
  it('stores the whole first line when it fits', () => {
    const line = 'How do I pause Ami for a day? [Pigeon test, Draft only lets Ami draft]';
    expect(chatSubjectFromText(line)).toBe(line);
  });

  it('cuts at 120 characters with an ellipsis, not at the old 60', () => {
    const line = 'x'.repeat(200);
    const subject = chatSubjectFromText(line);
    expect(subject.length).toBe(CHAT_SUBJECT_MAX);
    expect(subject.endsWith('…')).toBe(true);
  });

  it('keeps only the first line of a multi-line message', () => {
    expect(chatSubjectFromText('First line here\nsecond line\nthird')).toBe('First line here');
  });

  it('trims surrounding whitespace before taking the line', () => {
    expect(chatSubjectFromText('  \n  Padded first line  ')).toBe('Padded first line');
  });
});
