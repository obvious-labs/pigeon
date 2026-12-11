import { describe, expect, it } from 'vitest';

import { sessionStartedAt } from './view';

/**
 * The sessions rows' clock (issue #330, TZ-1 polish from the #331 walk):
 * the same zone rule the security log's rows follow, the viewer's zone,
 * never a silent runtime fallback (#302).
 */
describe('sessionStartedAt', () => {
  const at = new Date('2026-12-11T07:20:00.000Z');

  it('draws the UTC row exactly as the log-adjacent copy has always read', () => {
    expect(sessionStartedAt(at, 'UTC')).toBe('2026-12-11 07:20 UTC');
  });

  it('draws the same instant in the viewer zone it names', () => {
    expect(sessionStartedAt(at, 'America/New_York')).toBe('2026-12-11 02:20 America/New_York');
  });

  it('normalizes the midnight hour a 24-hour field can draw as 24', () => {
    expect(sessionStartedAt(new Date('2026-12-11T00:05:00.000Z'), 'UTC')).toBe(
      '2026-12-11 00:05 UTC',
    );
  });
});
