/**
 * The pigeonhole settings actions' seat lockout (OD10-01): every action
 * that changes the workspace's holes or name checks requireWritableSeat
 * first, so a seat locked out by the Fledgling downgrade (W-71) is refused
 * and never reaches the domain. One refusal test per mutating action;
 * trySortingAction is the read-only sorting sandbox and stays ungated.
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
  addPigeonholeAction,
  addSuggestedPigeonholeAction,
  editPigeonholeAction,
  renameWorkspaceAction,
} from './actions';

const context = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'member' },
} as unknown as Parameters<typeof requireWritableSeat>[0];

describe('every pigeonhole settings action refuses a locked-out seat (OD10-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceContext).mockResolvedValue(context);
    vi.mocked(requireWritableSeat).mockRejectedValue(new SeatLockedError());
  });

  const cases: Record<string, () => Promise<unknown>> = {
    addPigeonholeAction: () =>
      addPigeonholeAction({ name: 'Billing', description: 'Money questions', goesTo: null }),
    editPigeonholeAction: () =>
      editPigeonholeAction({
        pigeonholeId: 'hole-1',
        name: 'Billing',
        description: 'Money questions',
        goesTo: null,
        autonomy: 'draft_only',
      }),
    renameWorkspaceAction: () => renameWorkspaceAction('Fieldnote Studio'),
    addSuggestedPigeonholeAction: () => addSuggestedPigeonholeAction(),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} refuses with the seat-locked error before any domain call`, async () => {
      await expect(call()).rejects.toBeInstanceOf(SeatLockedError);
      expect(requireWritableSeat).toHaveBeenCalledTimes(1);
      expect(requireWritableSeat).toHaveBeenCalledWith(context);
    });
  }
});
