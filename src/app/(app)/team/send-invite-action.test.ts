/**
 * The sent notice's words (W-61, B-7): the prototype's sent line plus — on
 * Flock, where the service computed a seat quote — the price increase and
 * the new total, the words W-72 names. A Fledgling invite (no quote) keeps
 * the bare sent sentence.
 *
 * The inviter's name (W-79): the invitation names its inviter from the
 * session's user row — and magic-link sign-ins before the create-hook
 * left user rows with an empty name on the deployed database. Every other
 * render seam falls back through personDisplayName; this action is the one
 * seam that must never pass a blank, or the email draws " invited you to…".
 *
 * The seat lockout: sending an invitation changes the workspace's
 * seats, so the action checks requireWritableSeat before anything else — a
 * seat locked out by the Fledgling downgrade (W-71) is refused and never
 * reaches the domain.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendInvitation = vi.hoisted(() => vi.fn());

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireOwnerContext: vi.fn(),
  };
});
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
  NOT_OWNER_REFUSAL: 'Only the workspace’s owner can manage the team. Nothing was changed.',
  defaultEmailConnector: () => ({}),
  sendInvitation,
}));

import {
  SeatLockedError,
  RoleRefusedError,
  requireOwnerContext,
  type WorkspaceContext,
} from '@/auth/workspace';
import { OVER_FLEDGLING_SEATS } from '@/core/billing/seats';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';
import { requireAuthSession } from '@/auth/session';

import { sendInviteAction } from './send-invite-action';

const workspaceContext = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'owner' },
} as unknown as WorkspaceContext;

function inviteForm(address: string): FormData {
  const formData = new FormData();
  formData.set('email', address);
  return formData;
}

beforeEach(() => {
  vi.mocked(requireOwnerContext).mockResolvedValue(workspaceContext);
  vi.mocked(requireAuthSession).mockResolvedValue({
    user: { id: 'user-1', email: 'wren@birdseed.example', name: 'Wren Castellanos' },
  } as never);
  vi.mocked(sendInvitation).mockReset();
});

describe('sendInviteAction sent notice (W-61, W-72/B-7)', () => {
  beforeEach(() => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: true,
      invitation: { id: 'inv-1', email: 'new@birdseed.example' },
      // A live seat quote: the price increase and new total the success
      // state must say (W-72 — the audit's B-7 fix).
      seatQuote: { increase: '$29.00', newTotal: '$58.00' },
      // The result carries more fields in the real service; the notice's
      // words are all these tests read.
    } as never);
  });

  it('says the price increase and the new total alongside the sent line (B-7, W-72)', async () => {
    const state = await sendInviteAction(undefined, inviteForm('new@birdseed.example'));
    expect(state.tone).toBe('success');
    expect(state.message).toBe(
      'Invitation sent to new@birdseed.example. Their seat starts when they join.' +
        ' The price goes up by $29.00 a month, to $58.00.',
    );
  });

  it('keeps the prototype sentence when no quote was computed (Fledgling)', async () => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: true,
      invitation: { id: 'inv-1', email: 'new@birdseed.example' },
      seatQuote: null,
    } as never);
    const state = await sendInviteAction(undefined, inviteForm('new@birdseed.example'));
    expect(state.tone).toBe('success');
    expect(state.message).toBe(
      'Invitation sent to new@birdseed.example. Their seat starts when they join.',
    );
  });

  it("a refused send speaks the product's words, never the transport's (T-2, Q-4)", async () => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: false,
      code: 'email_failed',
      message: "The invitation didn't send. Wait a moment and try again.",
    } as never);
    const state = await sendInviteAction(undefined, inviteForm('new@birdseed.example'));
    expect(state.tone).toBe('error');
    expect(state.message).toBe("The invitation didn't send. Wait a moment and try again.");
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

describe('sendInviteAction invited role (A4, decision 0030)', () => {
  beforeEach(() => {
    vi.mocked(sendInvitation).mockResolvedValue({
      ok: true,
      invitation: { id: 'inv-1', email: 'new@birdseed.example' },
      seatQuote: null,
    } as never);
  });

  it('passes the picked role to the service', async () => {
    const formData = inviteForm('new@birdseed.example');
    formData.set('role', 'owner');
    await sendInviteAction(undefined, formData);
    expect(sendInvitation).toHaveBeenCalledWith({}, {}, expect.objectContaining({ role: 'owner' }));
  });

  it('sends no role when the picker did not render (defaults to member in the service)', async () => {
    await sendInviteAction(undefined, inviteForm('new@birdseed.example'));
    expect(sendInvitation).toHaveBeenCalledWith(
      {},
      {},
      expect.objectContaining({ role: undefined }),
    );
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

describe('sendInviteAction seat lockout', () => {
  beforeEach(() => {
    vi.mocked(requireOwnerContext).mockRejectedValue(new SeatLockedError());
  });

  it('refuses with the seat-locked words in the form state (W-71, B2)', async () => {
    const state = await sendInviteAction(undefined, inviteForm('teammate@birdseed.example'));
    expect(state.tone).toBe('error');
    expect(state.message).toBe(OVER_FLEDGLING_SEATS);
    expect(state.email).toBe('teammate@birdseed.example');
    // The gate refused first: the service never saw an invitation.
    expect(sendInvitation).not.toHaveBeenCalled();
  });
});

describe('sendInviteAction owner gate (B2, decision 0031)', () => {
  it('a member context draws the designed not-owner words, never a crash', async () => {
    vi.mocked(requireOwnerContext).mockRejectedValue(new RoleRefusedError('user-2', 'owner'));
    const state = await sendInviteAction(undefined, inviteForm('someone@birdseed.example'));
    expect(state.tone).toBe('error');
    expect(state.message).toBe(NOT_OWNER_REFUSAL);
    expect(state.email).toBe('someone@birdseed.example');
    expect(sendInvitation).not.toHaveBeenCalled();
  });
});
