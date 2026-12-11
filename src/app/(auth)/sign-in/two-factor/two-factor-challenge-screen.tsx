'use client';

/**
 * /sign-in/two-factor — the second-factor challenge screen (issue #330).
 *
 * The enforcement hook lands here after destroying the first-factor
 * session: the browser holds only the signed challenge cookie, so the
 * screen's one job is to collect the six-digit code from the person's
 * authenticator app and hand it to Better Auth's verify-totp endpoint,
 * which completes the sign-in (a fresh session cookie) and expires the
 * challenge. A wrong or expired challenge cookie is refused with 401 and
 * the screen offers the way back to a fresh sign-in.
 *
 * The code input is the design system's field, the card is the sign-in
 * card: the same chrome as the screen the person just came from.
 */

import { useState } from 'react';
import Link from 'next/link';

import { PigeonMark } from '@design/components/Brand';
import { authClient } from '@/auth/client';

/** The six digits an authenticator app shows, as the form accepts them. */
function codeError(code: string): string | undefined {
  if (!/^\d{6}$/.test(code.trim())) {
    return 'Enter the 6-digit code from your authenticator app.';
  }
  return undefined;
}

/** The refusal the verify call hands back: the upstream status and code. */
export interface VerifyRefused {
  status?: number;
  code?: unknown;
}

/** What a refused verify asks of the screen: stay with words, or go on. */
export type VerifyOutcome = { action: 'stay'; refusal: string } | { action: 'continue' };

/**
 * The outcome of a verify-totp attempt (F5), as a pure function so the
 * test reads the decision and not just the markup. Every refusal stays
 * on the challenge: navigating away on one was the regression, where the
 * app shell bounced the person to the plain sign-in form with no words.
 *
 * The words follow the security screen's refusals (enrollment confirm,
 * turn-off): what happened, whether anything was lost, the one thing
 * to do.
 */
export function verifyOutcome(verifyError: VerifyRefused | null | undefined): VerifyOutcome {
  if (!verifyError) return { action: 'continue' };
  if (verifyError.code === 'INVALID_CODE') {
    // A wrong code spends one of the five attempts and loses nothing:
    // the sign-in is still waiting on this screen. The sentence the
    // security screen refuses enrollment and turn-off with, plus the
    // nothing-lost word the challenge needs (the person just bounced
    // here from a sign-in they think may have gone somewhere).
    return {
      action: 'stay',
      refusal:
        'That code did not match. Nothing was lost; check your authenticator app and try again.',
    };
  }
  if (
    verifyError.code === 'INVALID_TWO_FACTOR_COOKIE' ||
    verifyError.code === 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE'
  ) {
    // The challenge is gone: expired after its ten minutes, or spent
    // after five attempts. Only a fresh sign-in link issues another one.
    return {
      action: 'stay',
      refusal: 'This challenge has expired. Start a new sign-in to try again.',
    };
  }
  return {
    action: 'stay',
    refusal: 'The code could not be checked. Try again.',
  };
}

export function TwoFactorChallengeScreen() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const malformed = codeError(code);
    if (malformed) {
      setError(malformed);
      return;
    }
    setError(undefined);
    setPending(true);
    const { error: verifyError } = await authClient.twoFactor.verifyTotp({
      code: code.trim(),
    });
    setPending(false);
    const outcome = verifyOutcome(verifyError);
    if (outcome.action === 'stay') {
      // The return is the F5 fix: a refused code keeps the browser on
      // the challenge so the refusal shows. Falling through to the
      // handoff below on a refusal bounced the person to the plain
      // sign-in form with no words.
      setError(outcome.refusal);
      return;
    }
    // The code verified: Better Auth set the session cookie and the
    // client's atom listener refreshes the session; the app shell takes
    // over from the root redirect.
    window.location.href = '/inbox/all';
  }

  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <div className="sign-in-brand">
          <PigeonMark onInk={false} />
          <span className="pg-wordmark">pigeon</span>
        </div>
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">Two-step verification</h1>
            <p className="sign-in-line">
              Enter the 6-digit code from your authenticator app to finish signing in.
            </p>
          </div>
          <form noValidate onSubmit={verify}>
            <div className="sign-in-field">
              <div className="pg-field">
                <label htmlFor="totp-code">Code</label>
                <input
                  id="totp-code"
                  className="pg-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  name="code"
                  value={code}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'totp-code-error' : undefined}
                  onChange={(event) => {
                    setCode(event.target.value);
                    if (error) setError(undefined);
                  }}
                />
                {error && (
                  <p className="pg-field-error" id="totp-code-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </div>
            <div className="sign-in-submit">
              <button className="pg-btn pg-btn--lg" type="submit" disabled={pending}>
                Verify code
              </button>
            </div>
          </form>
          <p className="sign-in-or" aria-hidden="true">
            or
          </p>
          <Link className="pg-btn pg-btn--quiet" href="/sign-in">
            Use a different way to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
