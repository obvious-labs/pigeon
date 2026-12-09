import { describe, expect, it, vi } from 'vitest';

/**
 * S-8: bare /inbox is not a 404 — it forwards to /inbox/all, the app's
 * canonical list URL. Signed-out visitors never reach the page: the proxy
 * guard sends them to /sign-in?next=/inbox first (the guard runs on the
 * /inbox prefix, so this test proves the matcher and the page's contract).
 */

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

async function expectInboxRedirect(): Promise<string> {
  const { default: InboxIndexPage } = await import('./page');
  try {
    await InboxIndexPage();
  } catch (error) {
    return (error as Error).message;
  }
  return 'NO_REDIRECT';
}

describe('GET /inbox (S-8)', () => {
  it('redirects to /inbox/all when signed in', async () => {
    await expect(expectInboxRedirect()).resolves.toBe('REDIRECT:/inbox/all');
  });
});

describe('the proxy guard covers the bare /inbox path', () => {
  it('sends a signed-out visitor to /sign-in?next=/inbox before the page runs', async () => {
    // Straight against the compiled middleware module — no Next runtime.
    const { proxy } = await import('@/proxy');
    const request = {
      url: 'http://localhost:3000/inbox',
      nextUrl: new URL('http://localhost:3000/inbox'),
      headers: new Headers(),
      cookies: {
        get: () => undefined,
      },
    } as never;
    const response = await proxy(request);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/sign-in?next=%2Finbox',
    );
  });
});
