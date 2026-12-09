/** The pure parts of Slack intake: subjects, timestamp parsing, author names. */
import { describe, expect, it } from 'vitest';

import { isRawSlackUserId, parseSentAt, slackAuthorName, subjectFromMessage } from './slack-intake';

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

describe('slackAuthorName', () => {
  it("keeps the scripted double's authorName on top", () => {
    expect(
      slackAuthorName({
        authorName: 'Nell Abara',
        user: 'U-nellabara',
        user_profile: { real_name: 'Profile Name' },
      }),
    ).toBe('Nell Abara');
  });

  it("prefers the event's real_name over lesser profile fields and the user id", () => {
    expect(
      slackAuthorName({
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara', display_name: 'nell' },
      }),
    ).toBe('Nell Abara');
    expect(slackAuthorName({ user: 'U-nellabara', user_profile: { display_name: 'nell' } })).toBe(
      'nell',
    );
  });

  it('skips empty profile fields instead of storing them', () => {
    expect(
      slackAuthorName({ user: 'U-nellabara', user_profile: { real_name: '  ', display_name: '' } }),
    ).toBe('U-nellabara');
  });

  it('falls back to the raw user id, then Unknown author', () => {
    expect(slackAuthorName({ user: 'U-nellabara' })).toBe('U-nellabara');
    expect(slackAuthorName({})).toBe('Unknown author');
  });
});

describe('isRawSlackUserId', () => {
  it("recognizes real Slack ids and the probe's dashed form", () => {
    expect(isRawSlackUserId('U0123ABCD')).toBe(true);
    expect(isRawSlackUserId('U-nellabara')).toBe(true);
  });

  it("never mistakes a person's name for an id", () => {
    expect(isRawSlackUserId('Nell Abara')).toBe(false);
    expect(isRawSlackUserId('Ursula')).toBe(false);
    expect(isRawSlackUserId('nell@fieldnote.example')).toBe(false);
  });
});
