/**
 * The pigeonhole settings actions' owner gate: every action
 * that changes the workspace's holes, name, or required sign-in
 * method passes through requireOwnerContext (decision 0031), so a seat
 * locked out by the Fledgling downgrade (W-71) or a member's call is
 * refused and never reaches the domain. One refusal test per mutating
 * action; trySortingAction is the read-only sorting sandbox and stays
 * ungated.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireOwnerContext: vi.fn(),
  };
});

import { SeatLockedError, requireOwnerContext } from '@/auth/workspace';
import {
  addPigeonholeAction,
  addSuggestedPigeonholeAction,
  editPigeonholeAction,
  renameWorkspaceAction,
  setRequiredSignInMethodAction,
} from './actions';

describe('every pigeonhole settings action refuses a locked-out seat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireOwnerContext).mockRejectedValue(new SeatLockedError());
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
    setRequiredSignInMethodAction: () => setRequiredSignInMethodAction('google'),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} refuses with the seat-locked error before any domain call`, async () => {
      await expect(call()).rejects.toBeInstanceOf(SeatLockedError);
      expect(requireOwnerContext).toHaveBeenCalledTimes(1);
    });
  }
});
