/**
 * The layout's trial gate (B-10, W-76): the Flock-trial sign-up cookie
 * rides any browser, so only the workspace's owner may start the trial
 * from it. Rendered server-side like the other UI tests — no DOM, no
 * browser; who startTrial sees is what can drift. Pre-fix, a signed-in
 * member carrying the cookie flipped the workspace to the trial.
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const cookieValue = vi.hoisted(() => ({ value: undefined as string | undefined }));
const startTrial = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
// The layout defers the trial write with after(). Next runs the
// callback after the response; the test runs it inline so the gate — who
// startTrial sees — stays synchronous to assert.
const after = vi.hoisted(() =>
  vi.fn((callback: () => unknown) => {
    void callback();
  }),
);

vi.mock('next/server', () => ({ after }));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ get: () => ({ value: cookieValue.value }) })),
}));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((location: string): never => {
    throw new Error(`redirect: ${location}`);
  }),
}));
vi.mock('@/auth/session', () => ({
  requireAuthSession: vi.fn(async () => ({
    user: { id: 'user-1', email: 'wren@birdseed.example', name: 'Wren Castellanos' },
  })),
}));
vi.mock('@/db', () => ({ getDb: () => ({}) }));
vi.mock('@/core/billing/service', () => ({ startTrial }));
vi.mock('@/core/billing/signup-intent', () => ({
  SIGNUP_INTENT_COOKIE: 'pigeon-signup-intent',
  parseSignupIntent: vi.fn((value: string | undefined) =>
    value === 'flock_trial' ? 'flock_trial' : undefined,
  ),
}));
vi.mock('@/core/setup/service', () => ({
  // The auth helper re-exports the creation function through this module;
  // the layout no longer calls it (S-3) but the import must still resolve.
  ensureWorkspaceForUser: vi.fn(),
  getSetupState: vi.fn(async () => null),
  isSetupIncomplete: vi.fn(() => false),
}));
vi.mock('@/core/workspace', () => ({
  getOrganization: vi.fn(async () => ({ id: 'org-1', name: 'Bird Seed' })),
  getWorkspaceIdForUser: vi.fn(async () => 'org-1'),
}));
vi.mock('@/core/shell/counts', () => ({
  getShellCounts: vi.fn(async () => ({
    inboxOpen: 0,
    holes: 0,
    flocksInAir: 0,
    amiDrafts: 0,
    connectorsConnected: 0,
    connectorsTotal: 0,
    amiAnsweredToday: 0,
    amiPaused: false,
  })),
}));
vi.mock('@/core/team/data', () => ({
  findMemberByEmail: vi.fn(async () => ({ role: 'member', jobTitle: null })),
}));
vi.mock('@/ui/shell/ShellFrame', () => ({
  ShellFrame: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/inbox/FindController', () => ({
  FindController: () => null,
}));
vi.mock('@/features/inbox/RevisionPoller', () => ({
  RevisionPoller: () => null,
}));
vi.mock('./sign-out-action', () => ({ signOutAction: vi.fn() }));
vi.mock('./ami/actions', () => ({ resumeAmiAction: vi.fn() }));
vi.mock('./pigeonhole-settings/actions', () => ({ renameWorkspaceAction: vi.fn() }));

import { findMemberByEmail } from '@/core/team/data';

import AppLayout from './layout';

/** The signed-in person's membership the gate reads (the account menu's lookup). */
function membershipRole(role: string) {
  vi.mocked(findMemberByEmail).mockResolvedValue({
    memberId: 'm-1',
    role,
    jobTitle: null,
    userId: 'user-1',
    name: 'Wren Castellanos',
    email: 'wren@birdseed.example',
    joinedAt: new Date(),
  } as never);
}

beforeEach(() => {
  startTrial.mockClear();
  cookieValue.value = undefined;
});

describe('the layout starts the Flock trial from the sign-up intent (P-7, B-10)', () => {
  it('the owner with the cookie starts the trial', async () => {
    membershipRole('owner');
    cookieValue.value = 'flock_trial';
    await renderToStaticMarkup(await AppLayout({ children: <></> }));
    expect(startTrial).toHaveBeenCalledWith({}, 'org-1');
  });

  it('a member with the cookie does not start the trial (B-10, W-76)', async () => {
    membershipRole('member');
    cookieValue.value = 'flock_trial';
    await renderToStaticMarkup(await AppLayout({ children: <></> }));
    expect(startTrial).not.toHaveBeenCalled();
  });

  it('the owner without the cookie stays on Fledgling', async () => {
    membershipRole('owner');
    await renderToStaticMarkup(await AppLayout({ children: <></> }));
    expect(startTrial).not.toHaveBeenCalled();
  });
});
