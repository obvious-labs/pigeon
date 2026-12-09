/**
 * The Ami settings actions' seat lockout (OD10-01): every action that
 * changes how Ami works — rules, pause, resume, autonomy — checks
 * requireWritableSeat first, so a seat locked out by the Fledgling
 * downgrade (W-71) is refused and never reaches the domain. One refusal
 * test per action.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireWorkspaceContext: vi.fn(),
    requireWritableSeat: vi.fn(),
  };
});

import { SeatLockedError, requireWritableSeat, requireWorkspaceContext } from '@/auth/workspace';
import {
  addHouseRuleAction,
  pauseAmiAction,
  removeHouseRuleAction,
  resumeAmiAction,
  setAutonomyAction,
} from './actions';

const context = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'member' },
} as unknown as Parameters<typeof requireWritableSeat>[0];

describe('every Ami settings action refuses a locked-out seat (OD10-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceContext).mockResolvedValue(context);
    vi.mocked(requireWritableSeat).mockRejectedValue(new SeatLockedError());
  });

  const cases: Record<string, () => Promise<unknown>> = {
    addHouseRuleAction: () => addHouseRuleAction('Reply within one business day.'),
    removeHouseRuleAction: () => removeHouseRuleAction('rule-1'),
    pauseAmiAction: () => pauseAmiAction(),
    resumeAmiAction: () => resumeAmiAction(),
    setAutonomyAction: () => setAutonomyAction('hole-1', 'draft_only'),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} refuses with the seat-locked error before any domain call`, async () => {
      await expect(call()).rejects.toBeInstanceOf(SeatLockedError);
      expect(requireWritableSeat).toHaveBeenCalledTimes(1);
      expect(requireWritableSeat).toHaveBeenCalledWith(context);
    });
  }
});
