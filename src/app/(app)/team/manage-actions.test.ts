/**
 * The team management edges' refusal words and pass-throughs (OD-19 WP2,
 * criteria B2/A1–A3's edges): a member context draws the designed
 * not-owner sentence (never a raw RoleRefusedError string), service
 * refusal codes map onto their words, and success revalidates the roster.
 * The gate itself is WP1's (owner-gates.db.test.ts keeps the real
 * requireOwnerContext); here it is mocked so the edge's mapping is what
 * the tests read.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const removeMember = vi.hoisted(() => vi.fn());
const updateMemberRole = vi.hoisted(() => vi.fn());
const deleteInvitation = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireOwnerContext: vi.fn(),
  };
});
vi.mock('@/core/team/service', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    removeMember,
    updateMemberRole,
    deleteInvitation,
  };
});

import { RoleRefusedError, requireOwnerContext, type WorkspaceContext } from '@/auth/workspace';
import { revalidatePath } from 'next/cache';
import {
  INVITATION_GONE_REFUSAL,
  LAST_OWNER_REFUSAL,
  MEMBER_GONE_REFUSAL,
  NOT_A_ROLE_REFUSAL,
  NOT_OWNER_REFUSAL,
} from '@/core/team/service';

import {
  changeMemberRoleAction,
  removeMemberAction,
  revokeInvitationAction,
} from './manage-actions';

const ownerContext = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'owner' },
} as unknown as WorkspaceContext;

beforeEach(() => {
  vi.mocked(requireOwnerContext).mockResolvedValue(ownerContext);
  vi.mocked(revalidatePath).mockReset();
  removeMember.mockReset();
  updateMemberRole.mockReset();
  deleteInvitation.mockReset();
});

describe('removeMemberAction', () => {
  it('succeeds and revalidates the roster', async () => {
    removeMember.mockResolvedValue({ ok: true });
    const result = await removeMemberAction('member-1');
    expect(result.ok).toBe(true);
    expect(removeMember).toHaveBeenCalledWith(
      {},
      { organizationId: 'org-1', memberId: 'member-1' },
    );
    expect(revalidatePath).toHaveBeenCalledWith('/team');
  });

  it('refuses a member context with the designed not-owner words (B2)', async () => {
    vi.mocked(requireOwnerContext).mockRejectedValue(new RoleRefusedError('user-2', 'owner'));
    const result = await removeMemberAction('member-1');
    expect(result).toEqual({ ok: false, error: NOT_OWNER_REFUSAL });
    expect(removeMember).not.toHaveBeenCalled();
  });

  it('maps the last-owner refusal onto its words (A5, B2)', async () => {
    removeMember.mockResolvedValue({ ok: false, code: 'last_owner' });
    const result = await removeMemberAction('owner-1');
    expect(result).toEqual({ ok: false, error: LAST_OWNER_REFUSAL });
  });

  it('maps a vanished member onto the refresh words', async () => {
    removeMember.mockResolvedValue({ ok: false, code: 'not_a_member' });
    const result = await removeMemberAction('member-1');
    expect(result).toEqual({ ok: false, error: MEMBER_GONE_REFUSAL });
  });
});

describe('changeMemberRoleAction', () => {
  it('passes the role through and succeeds', async () => {
    updateMemberRole.mockResolvedValue({ ok: true });
    const result = await changeMemberRoleAction('member-1', 'owner');
    expect(result.ok).toBe(true);
    expect(updateMemberRole).toHaveBeenCalledWith(
      {},
      { organizationId: 'org-1', memberId: 'member-1', role: 'owner' },
    );
    expect(revalidatePath).toHaveBeenCalledWith('/team');
  });

  it('maps the not-a-role refusal onto its words (B2)', async () => {
    updateMemberRole.mockResolvedValue({ ok: false, code: 'not_a_role' });
    const result = await changeMemberRoleAction('member-1', 'admin');
    expect(result).toEqual({ ok: false, error: NOT_A_ROLE_REFUSAL });
  });

  it('refuses a member context with the designed not-owner words (B2)', async () => {
    vi.mocked(requireOwnerContext).mockRejectedValue(new RoleRefusedError('user-2', 'owner'));
    const result = await changeMemberRoleAction('member-1', 'owner');
    expect(result).toEqual({ ok: false, error: NOT_OWNER_REFUSAL });
    expect(updateMemberRole).not.toHaveBeenCalled();
  });
});

describe('revokeInvitationAction', () => {
  it('deletes through the service and revalidates', async () => {
    deleteInvitation.mockResolvedValue(true);
    const result = await revokeInvitationAction('inv-1');
    expect(result.ok).toBe(true);
    expect(deleteInvitation).toHaveBeenCalledWith(
      {},
      { organizationId: 'org-1', invitationId: 'inv-1' },
    );
    expect(revalidatePath).toHaveBeenCalledWith('/team');
  });

  it('maps an already-gone invitation onto the refresh words', async () => {
    deleteInvitation.mockResolvedValue(false);
    const result = await revokeInvitationAction('inv-1');
    expect(result).toEqual({ ok: false, error: INVITATION_GONE_REFUSAL });
  });

  it('refuses a member context with the designed not-owner words (B2)', async () => {
    vi.mocked(requireOwnerContext).mockRejectedValue(new RoleRefusedError('user-2', 'owner'));
    const result = await revokeInvitationAction('inv-1');
    expect(result).toEqual({ ok: false, error: NOT_OWNER_REFUSAL });
    expect(deleteInvitation).not.toHaveBeenCalled();
  });
});
