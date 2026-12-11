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
    if (verifyError) {
      setError(
        verifyError.status === 401
          ? 'That code is not right, or the challenge has expired. Send a new sign-in link.'
          : 'The code could not be checked. Try again.',
      );
    }
    // On success Better Auth sets the session cookie and the client's
    // atom listener refreshes the session; the app shell takes over from
    // the root redirect.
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
