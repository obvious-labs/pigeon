import { describe, expect, it } from 'vitest';

import { SESSION_LIFETIME_SECONDS, SESSION_UPDATE_AGE_SECONDS, createAuth } from './index';

/**
 * The explicit session block (S-SESSION): the owner-confirmed values live in
 * createAuth's options, not in Better Auth's defaults, so a library default
 * change can never move them silently. The instance is built against a
 * throwing db handle — options assembly reads no data.
 */
describe('the createAuth session options', () => {
  const wiring = {
    db: new Proxy({} as never, {
      get() {
        throw new Error('options assembly must not touch the database');
      },
    }),
    email: { send: async () => ({ ok: true, sentAt: new Date().toISOString() }) },
    baseUrl: 'http://localhost:3000',
    secret: 'test-secret',
  };

  it('pins the 7-day lifetime and the 24-hour updateAge', () => {
    expect(SESSION_LIFETIME_SECONDS).toBe(60 * 60 * 24 * 7);
    expect(SESSION_UPDATE_AGE_SECONDS).toBe(60 * 60 * 24);
  });

  it('sets the session block explicitly, with cookieCache off and updateAccountOnSignIn off', () => {
    const auth = createAuth(wiring);
    const options = auth.options as {
      account?: { updateAccountOnSignIn?: boolean };
      session?: {
        expiresIn?: number;
        updateAge?: number;
        cookieCache?: { enabled?: boolean };
      };
    };
    expect(options.account?.updateAccountOnSignIn).toBe(false);
    expect(options.session?.expiresIn).toBe(60 * 60 * 24 * 7);
    expect(options.session?.updateAge).toBe(60 * 60 * 24);
    expect(options.session?.cookieCache?.enabled).toBe(false);
  });
});
