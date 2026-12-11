import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The Gmail callback's session edge (the Dec 10 checker
 * repro): a consent trip that arrives without a session must not silently
 * become a sign-in — the old shape dropped the trip's code and state with a
 * bare /sign-in redirect, and the Google sign-in that followed signed the
 * browser into whichever Pigeon account owned the chosen identity. The
 * route now reads (never replaces) the session, and a sessionless trip's
 * origin rides `next` so the person returns to the Connectors page after a
 * genuine sign-in.
 */

const mocked = vi.hoisted(() => ({
  readAuthSession: vi.fn(),
  completeGmailConsent: vi.fn(),
  getWorkspaceIdForUser: vi.fn(),
  getOrganization: vi.fn(),
  getDb: vi.fn(),
}));

vi.mock('@/auth/session', () => ({
  readAuthSession: mocked.readAuthSession,
}));

vi.mock('@/core/setup/service', async (importOriginal) => ({
  // Keep the real module (verifyConsentOrigin must verify real signatures);
  // only the consent completion is a scripted double.
  ...((await importOriginal()) as Record<string, unknown>),
  completeGmailConsent: mocked.completeGmailConsent,
}));

vi.mock('@/core/workspace', () => ({
  // S-3: the route resolves the session's workspace, never creates one.
  getWorkspaceIdForUser: mocked.getWorkspaceIdForUser,
  getOrganization: mocked.getOrganization,
  WorkspaceMissingError: class extends Error {
    constructor(userId: string) {
      super(`person ${userId} belongs to no workspace; setup is not finished`);
      this.name = 'WorkspaceMissingError';
    }
  },
}));

vi.mock('@/db', () => ({ getDb: mocked.getDb }));

vi.mock('@/env', () => ({
  getEnv: () => ({
    appEnv: 'ci',
    appUrl: 'https://app.trypigeon.test',
    betterAuthSecret: 'test-secret',
  }),
}));

import { GET } from './route';
// app may not import integrations directly (AGENTS.md "Where things go");
// the service re-exports the state builder for exactly this use.
import { buildGmailState } from '@/core/setup/service';

function requestWithParams(params: Record<string, string>) {
  const url = new URL('http://localhost:3000/api/connectors/gmail/callback');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return { nextUrl: url } as never;
}

function connectorsState(): string {
  // Built once per suite run: the signed state embeds a timestamp, so a
  // second build would not equal the state the route actually received.
  return (cachedState ??= buildGmailState(
    'org-1',
    'support@acme.example',
    'test-secret',
    'nonce-1',
    { connectors: true },
  ));
}

let cachedState: string | undefined;

describe('GET /api/connectors/gmail/callback', () => {
  beforeEach(() => {
    for (const fn of Object.values(mocked)) fn.mockReset();
  });

  describe('without a session', () => {
    it('redirects to sign-in carrying the Connectors origin from the verified state', async () => {
      const response = await GET(requestWithParams({ state: connectorsState() }));
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe(
        'http://localhost:3000/sign-in?next=%2Fconnectors',
      );
    });

    it('redirects to plain sign-in when there is no state', async () => {
      const response = await GET(requestWithParams({}));
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
    });

    it('redirects to plain sign-in for a setup trip (the app redirect handles setup)', async () => {
      const setupState = buildGmailState('org-1', 'support@acme.example', 'test-secret', 'nonce-1');
      const response = await GET(requestWithParams({ state: setupState }));
      expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
    });

    it('redirects to plain sign-in for a forged state (it proves no origin)', async () => {
      const response = await GET(requestWithParams({ state: 'forged.state.value.here' }));
      expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
    });
  });

  describe('with a session', () => {
    beforeEach(() => {
      mocked.readAuthSession.mockResolvedValue({
        user: { id: 'user-1', email: 'ops@acme.example' },
      });
      mocked.getDb.mockReturnValue({});
      mocked.getWorkspaceIdForUser.mockResolvedValue('org-1');
      mocked.getOrganization.mockResolvedValue({ id: 'org-1' });
    });

    it('completes the consent with the session user id and follows the service redirect', async () => {
      mocked.completeGmailConsent.mockResolvedValue({
        ok: true,
        redirectTo: '/connectors?connect=gmail-connected',
      });
      const response = await GET(
        requestWithParams({ state: connectorsState(), code: 'real-code' }),
      );
      expect(mocked.completeGmailConsent).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          organizationId: 'org-1',
          // The identity guard's owner-supplied dependency: the signed-in
          // person completing the consent.
          sessionUserId: 'user-1',
          code: 'real-code',
          state: connectorsState(),
        }),
      );
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe(
        'http://localhost:3000/connectors?connect=gmail-connected',
      );
    });

    it('carries the refusal sentence to the return page as the error param', async () => {
      mocked.completeGmailConsent.mockResolvedValue({
        ok: false,
        redirectTo: '/connectors',
        error: 'That Google account is already a Pigeon account.',
      });
      const response = await GET(
        requestWithParams({ state: connectorsState(), code: 'real-code' }),
      );
      expect(response.headers.get('location')).toBe(
        'http://localhost:3000/connectors?error=That+Google+account+is+already+a+Pigeon+account.',
      );
    });
  });
});
