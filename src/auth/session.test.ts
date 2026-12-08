import { describe, expect, it } from 'vitest';

import { hasSessionHeaders } from '@/auth/session';

/**
 * The (site) group's signed-in awareness: cookie presence only, so a public
 * page can render "Open the inbox" without touching the database (P-2).
 */

describe('hasSessionHeaders', () => {
  it('sees the Better Auth session cookie', () => {
    const headers = new Headers({ cookie: 'better-auth.session_token=abc.def; other=1' });
    expect(hasSessionHeaders(headers)).toBe(true);
  });

  it('reports signed out with no session cookie', () => {
    expect(hasSessionHeaders(new Headers())).toBe(false);
    expect(hasSessionHeaders(new Headers({ cookie: 'other=1' }))).toBe(false);
  });
});
