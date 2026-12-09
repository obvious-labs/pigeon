/**
 * The join action's security edge (first-pass red team audit, finding 1):
 * the invitation id is the only credential a signed-out caller carries, so
 * it may spend an email and never mint a session. The pre-fix action drove
 * Better Auth's verify endpoint server-side and copied the resulting
 * session cookies onto its own response — an account takeover from the id
 * alone. These tests pin the corrected shape.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.hoisted(() =>
  vi.fn((location: string): never => {
    throw new Error(`redirect: ${location}`);
  }),
);
const setCookie = vi.hoisted(() => vi.fn());
/** The Better Auth handler double: what the action's auth traffic reaches. */
const authHandler = vi.hoisted(() => vi.fn<(request: Request) => Promise<Response>>());

vi.mock('next/navigation', () => ({ redirect }));
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers({ origin: 'http://localhost:3000' })),
  cookies: vi.fn(async () => ({ set: setCookie })),
}));
vi.mock('@/auth', () => ({ getAuth: () => ({ handler: authHandler }) }));
vi.mock('@/auth/session', () => ({ readAuthSession: vi.fn() }));
vi.mock('@/core/team/service', () => ({ acceptInvitation: vi.fn() }));
vi.mock('@/db', () => ({ getDb: () => ({}) }));
vi.mock('@/env', () => ({ getEnv: () => ({ appUrl: 'http://localhost:3000' }) }));
vi.mock('@/data-access/team', () => ({ getInvitationDetail: vi.fn() }));
vi.mock('@/core/billing/connector', () => ({
  defaultBillingConnector: vi.fn(async () => ({ billing: BILLING, mode: 'emulated' })),
}));

import { getInvitationDetail } from '@/core/team/data';
import { acceptInvitation } from '@/core/team/service';
import { readAuthSession } from '@/auth/session';

import { acceptInvitationAction, joinInvitationAction } from './accept-join-action';

/** The billing double the action passes to the service (B-6's sync seam). */
const BILLING = { updateQuantity: vi.fn(async () => null) };

function liveInvitation() {
  return {
    detail: {
      invitation: {
        id: 'inv-1',
        organizationId: 'org-victim',
        email: 'owner@victim.example',
        role: null,
        status: 'pending' as const,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        inviterId: 'inviter-1',
        createdAt: new Date(),
      },
      workspaceName: 'Victim Co',
      inviterName: 'Owner',
      inviterEmail: 'owner@victim.example',
    },
  };
}

function expiredInvitation() {
  return {
    detail: {
      ...liveInvitation().detail,
      invitation: {
        ...liveInvitation().detail.invitation,
        expiresAt: new Date(Date.now() - 1000),
      },
    },
  };
}

async function expectThrownRedirect(location: string, run: () => Promise<void>) {
  await expect(run).rejects.toThrow(`redirect: ${location}`);
}

beforeEach(() => {
  vi.mocked(readAuthSession).mockResolvedValue(null);
  vi.mocked(getInvitationDetail).mockResolvedValue(undefined);
  vi.mocked(acceptInvitation).mockResolvedValue({ ok: false, outcome: 'used' });
  authHandler.mockResolvedValue(new Response(null, { status: 200 }));
  setCookie.mockClear();
  redirect.mockClear();
});

describe('joinInvitationAction signed-out path (audit finding 1)', () => {
  it('a signed-out click requests a sign-in email for the invited address and mints no session', async () => {
    const { detail } = liveInvitation();
    vi.mocked(getInvitationDetail).mockResolvedValue(detail);

    await expectThrownRedirect('/join/inv-1?sent=1', () => joinInvitationAction('inv-1'));

    // The only auth traffic is the real sign-in endpoint asking for the
    // email — never a verify drive, never a cookie write.
    expect(authHandler).toHaveBeenCalledTimes(1);
    const request = authHandler.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe('POST');
    expect(request.url).toBe('http://localhost:3000/api/auth/sign-in/magic-link');
    expect(JSON.parse(await request.text())).toMatchObject({
      email: 'owner@victim.example',
      callbackURL: '/join/inv-1',
    });
    // The invitation was not accepted on the id alone…
    expect(acceptInvitation).not.toHaveBeenCalled();
    // …and no session cookie was ever set on the action's response.
    expect(setCookie).not.toHaveBeenCalled();
  });

  it('a refused sign-in send lands back on the link with no email claimed and no accept', async () => {
    const { detail } = liveInvitation();
    vi.mocked(getInvitationDetail).mockResolvedValue(detail);
    authHandler.mockResolvedValue(new Response(null, { status: 429 }));

    await expectThrownRedirect('/join/inv-1', () => joinInvitationAction('inv-1'));

    expect(acceptInvitation).not.toHaveBeenCalled();
    expect(setCookie).not.toHaveBeenCalled();
  });

  it('a used, expired or unknown invitation requests no email at all', async () => {
    const { detail } = expiredInvitation();
    vi.mocked(getInvitationDetail).mockResolvedValue(detail);

    await expectThrownRedirect('/join/inv-1', () => joinInvitationAction('inv-1'));

    expect(authHandler).not.toHaveBeenCalled();
    expect(acceptInvitation).not.toHaveBeenCalled();
  });

  it('a session landing between render and click accepts under that session, sending no email', async () => {
    const { detail } = liveInvitation();
    vi.mocked(getInvitationDetail).mockResolvedValue(detail);
    vi.mocked(readAuthSession).mockResolvedValue({
      session: { id: 'session-1' },
      user: { id: 'user-victim', email: 'owner@victim.example' },
    } as never);
    vi.mocked(acceptInvitation).mockResolvedValue({
      ok: true,
      organizationId: 'org-victim',
      email: 'owner@victim.example',
      workspaceName: 'Victim Co',
    });

    await expectThrownRedirect('/inbox/all', () => joinInvitationAction('inv-1'));

    expect(authHandler).not.toHaveBeenCalled();
    expect(acceptInvitation).toHaveBeenCalledWith({}, BILLING, {
      invitationId: 'inv-1',
      actingEmail: 'owner@victim.example',
    });
  });
});

describe('acceptInvitationAction (audit finding 1, acceptance c)', () => {
  it('accepts only under a session whose email the service must match', async () => {
    const { detail } = liveInvitation();
    vi.mocked(getInvitationDetail).mockResolvedValue(detail);
    vi.mocked(readAuthSession).mockResolvedValue({
      session: { id: 'session-1' },
      user: { id: 'user-attacker', email: 'attacker@evil.example' },
    } as never);

    // The action hands the session's email to the service; the service's
    // email_mismatch refusal is pinned against the real implementation in
    // join-flow.db.test.ts. The edge here must pass the session's email —
    // never a form field or the invitation's own.
    await expectThrownRedirect('/join/inv-1', () => acceptInvitationAction('inv-1'));

    expect(acceptInvitation).toHaveBeenCalledWith({}, BILLING, {
      invitationId: 'inv-1',
      actingEmail: 'attacker@evil.example',
    });
  });

  it('a session lost between render and click finishes signing in first', async () => {
    vi.mocked(readAuthSession).mockResolvedValue(null);

    await expectThrownRedirect('/sign-in?next=%2Fjoin%2Finv-1', () =>
      acceptInvitationAction('inv-1'),
    );

    expect(acceptInvitation).not.toHaveBeenCalled();
  });
});
