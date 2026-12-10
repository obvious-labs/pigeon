/**
 * DB-2 on the join screen, the adjacent gap PR #305's sign-in work left
 * behind: without Google OAuth credentials the "Join with Google" anchor
 * and its or divider hide, exactly as the sign-in screen hides "Continue
 * with Google". Rendered server-side (react-dom/server) like the other UI
 * tests — it pins structure and words, which is what drifted.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The actions are 'use server' modules; the screen only binds them onto a
// form, so the test stubs them rather than pulling their Next.js edges in.
vi.mock('./accept-join-action', () => ({
  acceptInvitationAction: vi.fn(),
  joinInvitationAction: vi.fn(),
}));

import { JoinScreen } from './join-screen';

const props = {
  state: 'signed-out' as const,
  invitationId: 'inv-123',
  inviterName: 'Wren Castellanos',
  email: 'noor.haddad@birdseed.example',
  workspaceName: 'Bird Seed',
};

describe('Google optionality on the join screen (DB-2)', () => {
  it('writes the refusal line with ordinary punctuation — never an em dash (Q-5, the Dec 10 dogfood walk, defect 4c)', () => {
    // The walk found "to join — ask Wren Castellanos to send it again":
    // Q-5 bans em dashes in every word the product shows. The needles stop
    // at interpolation boundaries — renderToStaticMarkup splits adjacent
    // text nodes with <!-- --> comments.
    const html = renderToStaticMarkup(<JoinScreen {...props} state="mismatch" />);
    expect(html).toContain('Sign in as');
    expect(html).toContain('noor.haddad@birdseed.example');
    expect(html).toContain('to join');
    expect(html).toContain(', and ask');
    expect(html).toContain('Wren Castellanos');
    expect(html).toContain('to send it again if the address is wrong.');
    expect(html).not.toContain('\u2014');
  });

  it('hides Join with Google and the or divider when credentials are unset', () => {
    const html = renderToStaticMarkup(<JoinScreen {...props} googleEnabled={false} />);
    expect(html).not.toContain('Join with Google');
    expect(html).not.toContain('sign-in-or');
  });

  it('keeps the anchor when credentials are set', () => {
    const html = renderToStaticMarkup(<JoinScreen {...props} googleEnabled />);
    expect(html).toContain('Join with Google');
    expect(html).toContain('sign-in-or');
  });

  it('defaults to showing the anchor, like every other deployment', () => {
    const html = renderToStaticMarkup(<JoinScreen {...props} />);
    expect(html).toContain('Join with Google');
  });
});
