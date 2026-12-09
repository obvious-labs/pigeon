/**
 * The billing actions' role gate (OD10-01, W-76): the four billing actions
 * run behind requireOwnerBilling, whose owner check is the shared
 * requireRole helper — billing keeps no member.role comparison of its own.
 * When requireRole refuses, the edge sends the person back to /billing,
 * which draws the non-owner's view.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.hoisted(() =>
  vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
);

vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireWorkspaceContext: vi.fn(),
    requireRole: vi.fn(),
  };
});
vi.mock('@/core/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    getOrganization: vi.fn(async () => ({ name: 'Fieldnote Studio' })),
  };
});

import { requireRole, requireWorkspaceContext, RoleRefusedError } from '@/auth/workspace';
import {
  cancelFlockAction,
  resumeFlockAction,
  startCheckoutAction,
  startTrialAction,
} from './actions';

const context = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'member' },
} as unknown as Parameters<typeof requireRole>[0];

describe('every billing action refuses a non-owner (OD10-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceContext).mockResolvedValue(context);
    // The shared gate refuses: billing's own owner comparison is gone.
    vi.mocked(requireRole).mockRejectedValue(new RoleRefusedError('user-1', 'owner'));
  });

  const cases: Record<string, () => Promise<unknown>> = {
    startTrialAction: () => startTrialAction(),
    startCheckoutAction: () => startCheckoutAction('change'),
    cancelFlockAction: () => cancelFlockAction(),
    resumeFlockAction: () => resumeFlockAction(),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} sends the non-owner back to /billing`, async () => {
      await expect(call()).rejects.toThrow('NEXT_REDIRECT:/billing');
      expect(requireRole).toHaveBeenCalledTimes(1);
      expect(requireRole).toHaveBeenCalledWith(context, 'owner');
    });
  }
});
