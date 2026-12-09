/**
 * The sent notice's words (W-61): the prototype's sent state stops at
 * "Their seat starts when they join." The action once appended a seat
 * quote the prototype does not have; the non-null quote in the service's
 * result pins that it must not come back as words under the form.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'owner' },
  }),
}));
vi.mock('@/auth/session', () => ({
  requireAuthSession: async () => ({
    user: { id: 'user-1', email: 'wren@birdseed.example', name: 'Wren Castellanos' },
  }),
}));
vi.mock('@/data-access/team', () => ({
  findMemberByEmail: async () => undefined,
}));
vi.mock('@/data-access/workspace', () => ({
  getOrganization: async () => undefined,
}));
vi.mock('@/data-access/billing', () => ({ getSubscription: async () => undefined }));
vi.mock('@/core/team/service', () => ({
  NOT_AN_EMAIL: 'That is not an email address.',
  defaultEmailConnector: () => ({}),
  sendInvitation: vi.fn(),
}));

import { sendInvitation } from '@/core/team/service';
import { sendInviteAction } from './send-invite-action';

function inviteForm(address: string): FormData {
  const formData = new FormData();
  formData.set('email', address);
  return formData;
}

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
