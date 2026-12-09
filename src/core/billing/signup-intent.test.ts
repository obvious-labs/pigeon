import { describe, expect, it } from 'vitest';

import { FLOCK_TRIAL_INTENT, parseSignupIntent, SIGNUP_INTENT_COOKIE } from './signup-intent';

describe('the Flock-trial signup intent (P-7)', () => {
  it('carries the CTA mark under its exact name', () => {
    expect(SIGNUP_INTENT_COOKIE).toBe('pigeon_signup_intent');
    expect(FLOCK_TRIAL_INTENT).toBe('flock-trial');
    expect(parseSignupIntent(FLOCK_TRIAL_INTENT)).toBe('flock_trial');
  });

  it('reads anything else as no intent, so a regular sign-up stays on Fledgling', () => {
    expect(parseSignupIntent(undefined)).toBeUndefined();
    expect(parseSignupIntent('')).toBeUndefined();
    expect(parseSignupIntent('start')).toBeUndefined();
    expect(parseSignupIntent('flock-trial-extra')).toBeUndefined();
    expect(parseSignupIntent('FLOCK-TRIAL')).toBeUndefined();
  });
});
