import { beforeEach, describe, expect, it, vi } from 'vitest';

type NextRequestLike = { nextUrl: URL };

/**
 * S-5 at the Google edge: the `next` query reaches Better Auth as the OAuth
 * callbackURL, so the shared validator must refuse the scheme-relative and
 * backslash-host forms before the sign-in social call is made.
 */

const mocked = vi.hoisted(() => ({
  signInSocial: vi.fn(),
}));

vi.mock('@/auth', () => ({
  getAuth: () => ({
    api: { signInSocial: mocked.signInSocial },
  }),
}));

import { GET } from './route';

function requestWithNext(next: string | undefined): NextRequestLike {
  const url = new URL('http://localhost:3000/api/auth/google');
  if (next !== undefined) {
    url.searchParams.set('next', next);
  }
  return { nextUrl: url };
}

describe('GET /api/auth/google', () => {
  beforeEach(() => {
    mocked.signInSocial.mockReset();
    mocked.signInSocial.mockResolvedValue({
      url: 'https://accounts.google.com/o/oauth2/auth?client_id=x',
    });
  });

  it('keeps an ordinary same-site path as the callback URL', async () => {
    await GET(requestWithNext('/inbox/all') as never);
    expect(mocked.signInSocial).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ callbackURL: '/inbox/all' }),
      }),
    );
  });

  it('falls back to /inbox/all on scheme-relative and backslash-host next values', async () => {
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example']) {
      await GET(requestWithNext(next) as never);
      expect(mocked.signInSocial).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ callbackURL: '/inbox/all' }),
        }),
      );
    }
  });

  it('uses /inbox/all when no next is given', async () => {
    await GET(requestWithNext(undefined) as never);
    expect(mocked.signInSocial).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ callbackURL: '/inbox/all' }),
      }),
    );
  });
});
