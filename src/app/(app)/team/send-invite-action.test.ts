/**
 * The sent notice's words (W-61): the prototype's sent state stops at
 * "Their seat starts when they join." The action once appended a seat
 * quote the prototype does not have; the non-null quote in the service's
 * result pins that it must not come back as words under the form.
 *
 * The inviter's name (W-79): the invitation names its inviter from the
 * session's user row — and magic-link sign-ins before the create-hook
 * left user rows with an empty name on the deployed database. Every other
 * render seam falls back through personDisplayName; this action is the one
 * seam that must never pass a blank, or the email draws " invited you to…".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendInvitation = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: vi.fn(async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'owner' },
  })),
}));
vi.mock('@/auth/session', () => ({
  requireAuthSession: vi.fn(),
}));
vi.mock('@/data-access/team', () => ({
  findMemberByEmail: vi.fn(async () => undefined),
}));
vi.mock('@/data-access/workspace', () => ({
  getOrganization: vi.fn(async () => undefined),
}));
vi.mock('@/data-access/billing', () => ({ getSubscription: vi.fn(async () => undefined) }));
vi.mock('@/core/team/service', () => ({
  NOT_AN_EMAIL: 'That is not an email address.',
  defaultEmailConnector: () => ({}),
  sendInvitation,
}));

import { requireAuthSession } from '@/auth/session';

import { sendInviteAction } from './send-invite-action';

function inviteForm(address: string): FormData {
  const formData = new FormData();
  formData.set('email', address);
  return formData;
}

beforeEach(() => {
  vi.mocked(requireAuthSession).mockResolvedValue({
    user: { id: 'user-1', email: 'wren@birdseed.example', name: 'Wren Castellanos' },
  } as never);
  vi.mocked(sendInvitation).mockReset();
});

describe('sendInviteAction sent notice (W-61)', () => {
  beforeEach(() => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: true,
      invitation: { id: 'inv-1', email: 'new@birdseed.example' },
      // A live seat quote: exactly what must stay out of the notice.
      seatQuote: { increase: '$29', newTotal: '$58' },
      // The result carries more fields in the real service; the notice's
      // words are all these tests read.
    } as never);
  });

  it('ends at the prototype sentence, with no seat pricing', async () => {
    const state = await sendInviteAction(undefined, inviteForm('new@birdseed.example'));
    expect(state.tone).toBe('success');
    expect(state.message).toBe(
      'Invitation sent to new@birdseed.example. Their seat starts when they join.',
    );
  });

  it('passes a refusal through with its own words', async () => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: false,
      code: 'not_an_email',
      message: 'That is not an email address.',
    } as never);
    const state = await sendInviteAction(undefined, inviteForm('not-an-address'));
    expect(state.tone).toBe('error');
    expect(state.message).toBe('That is not an email address.');
  });
});

describe('sendInviteAction inviter name (W-79)', () => {
  beforeEach(() => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: true,
      invitation: { id: 'inv-1', email: 'new@birdseed.example' },
      seatQuote: null,
    } as never);
  });

  it("derives the inviter's name when the session user row predates the create-hook", async () => {
    vi.mocked(requireAuthSession).mockResolvedValue({
      user: { id: 'user-1', name: '', email: 'wren.castellanos@birdseed.example' },
    } as never);

    await sendInviteAction(undefined, inviteForm('new@birdseed.example'));

    expect(sendInvitation).toHaveBeenCalledWith(
      {},
      {},
      expect.objectContaining({ inviterName: 'Wren' }),
    );
  });

  it("keeps the session user's own name when the row has one", async () => {
    await sendInviteAction(undefined, inviteForm('new@birdseed.example'));

    expect(sendInvitation).toHaveBeenCalledWith(
      {},
      {},
      expect.objectContaining({ inviterName: 'Wren Castellanos' }),
    );
  });
});
