import { describe, expect, it } from 'vitest';

import { testSignInDecision } from './route';

/**
 * The dev-only test sign-in (decision 0010) must refuse to exist by default:
 * no flag, no route — a 404 indistinguishable from a missing path, on every
 * deployed environment even if someone sets the flag there. The decision is
 * pure so this proof needs no environment wiring.
 */

describe('the test sign-in decision', () => {
  it('refuses while the flag is unset — the default everywhere', () => {
    expect(testSignInDecision({ appEnv: 'sandbox', allowTestSignIn: false })).toBe('refuse');
  });

  it('allows the route only in the sandbox with the flag set', () => {
    expect(testSignInDecision({ appEnv: 'sandbox', allowTestSignIn: true })).toBe('allow');
  });

  it('refuses on every deployed environment even with the flag set', () => {
    for (const appEnv of ['ci', 'preview', 'production'] as const) {
      expect(testSignInDecision({ appEnv, allowTestSignIn: true })).toBe('refuse');
    }
  });
});
