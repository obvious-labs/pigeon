import { describe, expect, it } from 'vitest';

import { formatWhen } from './when';

describe('formatWhen (W-81, W-82)', () => {
  it('says just now within the first minute', () => {
    const createdAt = new Date('2026-12-08T09:40:00Z');
    expect(formatWhen(createdAt, new Date('2026-12-08T09:40:59Z'))).toBe('just now');
  });

  it('says today at H:MM for the rest of the same day, hours unpadded', () => {
    const createdAt = new Date('2026-12-08T09:40:00Z');
    expect(formatWhen(createdAt, new Date('2026-12-08T21:05:00Z'))).toBe('today at 9:40');
  });

  it('says yesterday at H:MM on the following day', () => {
    const createdAt = new Date('2026-12-07T18:05:00Z');
    expect(formatWhen(createdAt, new Date('2026-12-08T09:40:00Z'))).toBe('yesterday at 18:05');
  });

  it('falls back to the short date for older notes, as the prototype draws it', () => {
    const createdAt = new Date('2026-12-03T12:00:00Z');
    expect(formatWhen(createdAt, new Date('2026-12-08T09:40:00Z'))).toBe('Dec 3');
    expect(formatWhen(new Date('2026-11-26T12:00:00Z'), new Date('2026-12-08T09:40:00Z'))).toBe(
      'Nov 26',
    );
  });

  it('does not call a future note just now', () => {
    const createdAt = new Date('2026-12-08T09:41:00Z');
    expect(formatWhen(createdAt, new Date('2026-12-08T09:40:00Z'))).toBe('today at 9:41');
  });
});
