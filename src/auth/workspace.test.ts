import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OVER_FLEDGLING_SEATS } from '@/core/billing/seats';

/**
 * The auth helpers' refusals (OD4-06): a role the member does not hold is
 * refused by name, and a signed-out API caller gets the 401 response the
 * poller parses — never an HTML sign-in page.
 */
const mocked = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/auth/session', () => ({
  readAuthSession: () => Promise.resolve(mocked.session),
  requireAuthSession: () => Promise.resolve(mocked.session),
}));

import {
  RoleRefusedError,
  SeatLockedError,
  requireRole,
  requireWorkspaceContextForApi,
} from './workspace';
import type { WorkspaceContext } from './workspace';

function contextWithRole(role: string): WorkspaceContext {
  return {
    db: {} as WorkspaceContext['db'],
    organizationId: 'org-1',
    userId: 'user-1',
    member: {
      id: 'member-1',
      organizationId: 'org-1',
      userId: 'user-1',
      role,
      jobTitle: null,
      createdAt: new Date(),
    } as WorkspaceContext['member'],
  };
}

describe('requireRole', () => {
  it('passes a member holding the required role', async () => {
    await expect(requireRole(contextWithRole('owner'), 'owner')).resolves.toBeUndefined();
  });

  it('refuses a member who does not hold it', async () => {
    await expect(requireRole(contextWithRole('member'), 'owner')).rejects.toThrow(
      RoleRefusedError,
    );
  });
});

describe('SeatLockedError', () => {
  it('carries the words W-71 names for the locked-out teammate', () => {
    expect(new SeatLockedError().message).toBe(OVER_FLEDGLING_SEATS);
  });
});

describe('requireWorkspaceContextForApi', () => {
  beforeEach(() => {
    mocked.session = null;
  });

  it('answers a signed-out caller with the 401 JSON the poller parses', async () => {
    const outcome = await requireWorkspaceContextForApi();
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.response.status).toBe(401);
    await expect(outcome.response.json()).resolves.toEqual({ error: 'signed_out' });
  });
});
