/**
 * The reply actions' seat lockout (OD10-01): every reply action — approve,
 * undo, edit, take over, retry, the composer send — checks
 * requireWritableSeat before anything touches a row, so a seat locked out
 * by the Fledgling downgrade (W-71) is refused with the seat-locked error
 * and never reaches the domain. One refusal test per action.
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
  approveDraftAction,
  editDraftAction,
  retryDraftAction,
  sendReplyAction,
  takeOverAction,
  undoDraftAction,
} from './actions';

const context = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'member' },
} as unknown as Parameters<typeof requireWritableSeat>[0];

describe('every reply action refuses a locked-out seat (OD10-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceContext).mockResolvedValue(context);
    vi.mocked(requireWritableSeat).mockRejectedValue(new SeatLockedError());
  });

  const cases: Record<string, () => Promise<unknown>> = {
    approveDraftAction: () => approveDraftAction({ draftId: 'd1', refundApproved: false }),
    undoDraftAction: () => undoDraftAction({ draftId: 'd1' }),
    editDraftAction: () => editDraftAction({ draftId: 'd1', body: 'edited' }),
    takeOverAction: () => takeOverAction({ draftId: 'd1' }),
    retryDraftAction: () => retryDraftAction({ draftId: 'd1' }),
    sendReplyAction: () => sendReplyAction({ conversationId: 'c1', body: 'a reply' }),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} refuses with the seat-locked error before any domain call`, async () => {
      await expect(call()).rejects.toBeInstanceOf(SeatLockedError);
      // The gate ran once, with the action's own workspace context; the
      // domain seams behind it (next/cache is mocked, core is never
      // reached) never fire because the gate throws first.
      expect(requireWritableSeat).toHaveBeenCalledTimes(1);
      expect(requireWritableSeat).toHaveBeenCalledWith(context);
    });
  }
});
