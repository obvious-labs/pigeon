/**
 * The second-factor challenge screen (issue #330), states pinned word for
 * word (the safeguard's Q-5/Q-10 rule for exact words):
 *
 *  1. the ask — the card names the factor, the code field, the way back;
 *  2. a wrong code (F5) — the refusal shows on the challenge card and the
 *     browser stays put. Before the fix the verify handler fell through to
 *     the app handoff on every outcome, so a wrong code navigated to the
 *     app, the root redirect bounced it to the plain sign-in form, and no
 *     words ever showed. The navigation must fire on success only, which
 *     is what the happy-dom clicks pin.
 */
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The auth client pulls Better Auth's browser bundle in; the screen only
// awaits its verifyTotp result, so the test stubs it.
vi.mock('@/auth/client', () => ({
  authClient: { twoFactor: { verifyTotp: vi.fn() } },
}));

import { authClient } from '@/auth/client';
import { TwoFactorChallengeScreen, verifyOutcome } from './two-factor-challenge-screen';

describe('verifyOutcome (F5)', () => {
  it('stays on a wrong code: nothing was lost, retry on the spot', () => {
    expect(verifyOutcome({ status: 401, code: 'INVALID_CODE' })).toEqual({
      action: 'stay',
      refusal:
        'That code did not match. Nothing was lost; check your authenticator app and try again.',
    });
  });

  it('stays on an expired or spent challenge with the restart words', () => {
    expect(verifyOutcome({ status: 401, code: 'INVALID_TWO_FACTOR_COOKIE' })).toEqual({
      action: 'stay',
      refusal: 'This challenge has expired. Start a new sign-in to try again.',
    });
    expect(verifyOutcome({ status: 400, code: 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE' })).toEqual({
      action: 'stay',
      refusal: 'This challenge has expired. Start a new sign-in to try again.',
    });
  });

  it('stays with the check words on a refusal the endpoint does not name', () => {
    expect(verifyOutcome({ status: 500 })).toEqual({
      action: 'stay',
      refusal: 'The code could not be checked. Try again.',
    });
  });

  it('continues to the app on success only', () => {
    expect(verifyOutcome(null)).toEqual({ action: 'continue' });
    expect(verifyOutcome(undefined)).toEqual({ action: 'continue' });
  });
});

describe('the challenge card', () => {
  const html = renderToStaticMarkup(<TwoFactorChallengeScreen />);

  it('names the factor and the ask, and offers the way back', () => {
    expect(html).toContain('Two-step verification');
    expect(html).toContain(
      'Enter the 6-digit code from your authenticator app to finish signing in.',
    );
    expect(html).toContain('Use a different way to sign in');
  });

  it('renders no refusal before a verify was refused', () => {
    expect(html).not.toContain('That code did not match');
    expect(html).not.toContain('challenge has expired');
  });

  it('obeys Q-5: no em dash anywhere on the card', () => {
    expect(html).not.toContain('—');
    expect(html).not.toContain('–');
  });
});

describe('a refused code stays on the challenge (F5)', () => {
  // happy-dom lets the window's location property be replaced, which the
  // screen's success handoff writes; the tests read the writes.
  const navigations: string[] = [];
  const originalLocation = window.location;

  function captureNavigation() {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get href() {
          return `${originalLocation.origin}/`;
        },
        set href(value: string) {
          navigations.push(value);
        },
      },
    });
  }

  afterEach(async () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    navigations.length = 0;
    vi.mocked(authClient.twoFactor.verifyTotp).mockReset();
  });

  /**
   * Render the screen live, type a code, and submit the form. Returns the
   * alert line read before the unmount (unmounting clears the container).
   */
  async function submitCode(code: string): Promise<{ alertText: string | null }> {
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react-dom/test-utils');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      act(() => {
        root.render(<TwoFactorChallengeScreen />);
      });
      const input = host.querySelector('#totp-code') as HTMLInputElement;
      expect(input).toBeDefined();
      const setValue = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )!.set!;
      await act(async () => {
        setValue.call(input, code);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const form = host.querySelector('form')!;
      await act(async () => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
      const alertText = host.querySelector('[role="alert"]')?.textContent ?? null;
      return { alertText };
    } finally {
      await act(async () => {
        root.unmount();
      });
      host.remove();
    }
  }

  it('shows the refusal in place and never navigates', async () => {
    captureNavigation();
    vi.mocked(authClient.twoFactor.verifyTotp).mockResolvedValue({
      data: null,
      error: { status: 401, code: 'INVALID_CODE' },
    });
    const { alertText } = await submitCode('000000');
    expect(alertText).toBe(
      'That code did not match. Nothing was lost; check your authenticator app and try again.',
    );
    // The regression: the handler used to fall through to the app handoff
    // on a refusal, bouncing the browser to the plain sign-in form.
    expect(navigations).toEqual([]);
  });

  it('still hands the browser to the app when the code verifies', async () => {
    captureNavigation();
    vi.mocked(authClient.twoFactor.verifyTotp).mockResolvedValue({
      data: null,
      error: null,
    });
    await submitCode('123456');
    expect(navigations).toEqual(['/inbox/all']);
  });
});
