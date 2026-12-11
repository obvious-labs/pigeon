/**
 * woc_er1: sign-in never announces "Check your email" for a link the email
 * provider did not send. Three states pinned, word for word:
 *
 *  1. a failed send (Resend decline, adapter throw) — the failure card with
 *     Try again and Continue with Google, never the success copy;
 *  2. a send that went out — the prototype's success copy, unchanged;
 *  3. an unknown address — the same success screen (Better Auth writes the
 *     verification record for any address; the user is created on verify).
 *
 * Rendered server-side (react-dom/server) like the other UI tests: it pins
 * structure and words, which is what drifted. The send-outcome decision is
 * read through nextScreenAfterSend so the routing, not only the markup, is
 * under test.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The auth client pulls Better Auth's browser bundle in; the screen only
// awaits its magicLink result, so the test stubs it.
vi.mock('@/auth/client', () => ({
  authClient: { signIn: { magicLink: vi.fn() } },
}));

import {
  SignInFailed,
  SignInGoogleRequired,
  SignInSent,
  SignInScreen,
  nextScreenAfterSend,
} from './sign-in-screen';

const noop = () => {};

describe('send-outcome routing (woc_er1)', () => {
  it('lands a failed send on the failure screen, never the success screen', () => {
    expect(nextScreenAfterSend(new Error('The sign-in email to x was not sent'))).toBe('failed');
    expect(nextScreenAfterSend({ message: 'Resend declined' })).toBe('failed');
  });

  it('keeps a send that went out on the success screen', () => {
    expect(nextScreenAfterSend(null)).toBe('sent');
    expect(nextScreenAfterSend(undefined)).toBe('sent');
  });

  it('lands the workspace-required refusal on the Google-required screen (issue #330)', () => {
    expect(nextScreenAfterSend({ code: 'SIGN_IN_METHOD_REQUIRED' })).toBe('google-required');
    expect(nextScreenAfterSend({ code: 'INVALID_TOKEN' })).toBe('failed');
  });
});

describe('the Google-required screen (issue #330)', () => {
  const html = renderToStaticMarkup(<SignInGoogleRequired onUseDifferentEmail={noop} />);

  it('says what is required, not a generic failure', () => {
    expect(html).toContain('Sign in with Google');
    expect(html).toContain(
      'This workspace requires signing in with Google. Email sign-in links are turned off for it.',
    );
  });

  it('renders no success or failure copy', () => {
    expect(html).not.toContain('Check your email');
    expect(html).not.toContain('The email didn’t send');
  });

  it('leads with the Google button and keeps a way back to the form', () => {
    expect(html).toContain('Continue with Google');
    expect(html).toContain('Use a different email');
  });

  it('keeps the Next handoff on the Google link', () => {
    const withNext = renderToStaticMarkup(
      <SignInGoogleRequired next="/inbox/all" onUseDifferentEmail={noop} />,
    );
    expect(withNext).toContain('/api/auth/google?next=%2Finbox%2Fall');
  });

  it('hides the Google button when credentials are unset', () => {
    const without = renderToStaticMarkup(
      <SignInGoogleRequired onUseDifferentEmail={noop} googleEnabled={false} />,
    );
    expect(without).not.toContain('Continue with Google');
  });

  it('obeys Q-5: no em dash anywhere in the card', () => {
    expect(html).not.toContain('—');
    expect(html).not.toContain('–');
  });
});

describe('Google optionality', () => {
  it('hides Continue with Google and the or divider when credentials are unset', () => {
    const html = renderToStaticMarkup(<SignInScreen googleEnabled={false} />);
    expect(html).not.toContain('Continue with Google');
    expect(html).not.toContain('sign-in-or');
  });

  it('keeps the button when credentials are set', () => {
    const html = renderToStaticMarkup(<SignInScreen googleEnabled />);
    expect(html).toContain('Continue with Google');
  });

  it('offers only Try again on the failure screen when Google is unset', () => {
    const html = renderToStaticMarkup(
      <SignInFailed
        email="wren.castellanos@birdseed.example"
        onRetry={noop}
        googleEnabled={false}
      />,
    );
    expect(html).not.toContain('Continue with Google');
    expect(html).toContain(
      'The email to wren.castellanos@birdseed.example didn’t send. Try again.',
    );
  });
});

describe('the failure screen (woc_er1)', () => {
  const html = renderToStaticMarkup(
    <SignInFailed email="wren.castellanos@birdseed.example" onRetry={noop} />,
  );

  it('never renders the success copy', () => {
    expect(html).not.toContain('Check your email');
    expect(html).not.toContain('We sent a link');
  });

  it("says what happened and the two ways forward, in the owner's words", () => {
    // The build owner's Dec 9 wording, word for word: one sentence naming
    // the email, one offering the two ways forward.
    expect(html).toContain('The email didn’t send');
    expect(html).toContain(
      'The email to wren.castellanos@birdseed.example didn’t send. Try again, or continue with Google.',
    );
  });

  it('obeys Q-5: no em dash anywhere in the failure card', () => {
    expect(html).not.toContain('—');
    expect(html).not.toContain('–');
  });

  it('offers Try again and the Google option', () => {
    expect(html).toContain('Try again');
    expect(html).toContain('Continue with Google');
  });

  it('keeps the Next handoff on the Google link', () => {
    const withNext = renderToStaticMarkup(
      <SignInFailed email="wren.castellanos@birdseed.example" next="/inbox/all" onRetry={noop} />,
    );
    expect(withNext).toContain('/api/auth/google?next=%2Finbox%2Fall');
  });
});

describe('the success screen (woc_er1, unchanged)', () => {
  const html = renderToStaticMarkup(
    <SignInSent email="wren.castellanos@birdseed.example" onUseDifferentEmail={noop} />,
  );

  it('keeps the prototype success copy', () => {
    expect(html).toContain('Check your email');
    expect(html).toContain('We sent a link to wren.castellanos@birdseed.example');
    expect(html).toContain('It works once, for 15 minutes.');
    expect(html).toContain('Use a different email');
  });

  it('renders no failure copy', () => {
    expect(html).not.toContain('The email didn’t send');
    expect(html).not.toContain('Try again');
  });
});

describe('the unknown-address path (woc_er1, unchanged)', () => {
  // An address with no account takes the same send path: the verification
  // record exists and the email goes out, so the success screen is exactly
  // the seeded address's — no failure card, no different words.
  const html = renderToStaticMarkup(
    <SignInSent email="newcomer@no-account.example" onUseDifferentEmail={noop} />,
  );

  it('shows the same success screen as any other sent address', () => {
    expect(html).toContain('Check your email');
    expect(html).toContain('We sent a link to newcomer@no-account.example');
    expect(html).toContain('It works once, for 15 minutes.');
    expect(html).not.toContain('The email didn’t send');
  });
});

describe('the form (woc_er1, unchanged)', () => {
  it('renders the form words and the Google option on first paint', () => {
    const html = renderToStaticMarkup(<SignInScreen />);
    expect(html).toContain('Sign in to Pigeon');
    expect(html).toContain('Enter your email and we&#x27;ll send you a link.');
    expect(html).toContain('Send link');
    expect(html).toContain('Continue with Google');
  });
});
