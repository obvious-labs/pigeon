/** The pure parts of Slack intake: subjects and timestamp parsing. */
import { describe, expect, it } from 'vitest';

import { parseSentAt, subjectFromMessage } from './slack-intake';

describe('subjectFromMessage', () => {
  it('uses the first line, flattened', () => {
    expect(subjectFromMessage('How do I invite a teammate?\nAsking for a friend.')).toBe(
      'How do I invite a teammate?',
    );
  });

  it('truncates long openings to a readable subject', () => {
    const long = 'a'.repeat(120);
    const subject = subjectFromMessage(long);
    expect(subject.length).toBe(80);
    expect(subject.endsWith('...')).toBe(true);
  });
});

describe('parseSentAt', () => {
  it('reads Slack epoch-second timestamps', () => {
    const parsed = parseSentAt('1728732000.000100');
    expect(parsed.getTime()).toBe(1728732000000);
  });

  it('reads ISO timestamps, as the scripted double speaks them', () => {
    expect(parseSentAt('2026-10-12T09:40:00.000Z').toISOString()).toBe('2026-10-12T09:40:00.000Z');
  });

  it('refuses anything else', () => {
    expect(() => parseSentAt('not a time')).toThrow();
  });
});
