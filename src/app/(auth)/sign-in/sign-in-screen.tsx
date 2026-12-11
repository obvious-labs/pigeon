'use client';

import { useEffect, useState } from 'react';

import { PigeonMark } from '@design/components/Brand';
import { authClient } from '@/auth/client';
import { signInAddressError } from '@/core/shared/text';

const GOOGLE_MARK =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjI0Ij48cGF0aCBkPSJNMjIuNTYgMTIuMjVjMC0uNzgtLjA3LTEuNTMtLjItMi4yNUgxMnY0LjI2aDUuOTJjLS4yNiAxLjM3LTEuMDQgMi41My0yLjIxIDMuMzF2Mi43N2gzLjU3YzIuMDgtMS45MiAzLjI4LTQuNzQgMy4yOC04LjA5eiIgZmlsbD0iIzQyODVGNCIvPjxwYXRoIGQ9Ik0xMiAyM2MyLjk3IDAgNS40Ni0uOTggNy4yOC0yLjY2bC0zLjU3LTIuNzdjLS45OC42Ni0yLjIzIDEuMDYtMy43MSAxLjA2LTIuODYgMC01LjI5LTEuOTMtNi4xNi00LjUzSDIuMTh2Mi44NEMzLjk5IDIwLjUzIDcuNyAyMyAxMiAyM3oiIGZpbGw9IiMzNEE4NTMiLz48cGF0aCBkPSJNNS44NCAxNC4wOWMtLjIyLS42Ni0uMzUtMS4zNi0uMzUtMi4wOXMuMTMtMS40My4zNS0yLjA5VjcuMDdIMi4xOEMxLjQzIDguNTUgMSAxMC4yMiAxIDEycy40MyAzLjQ1IDEuMTggNC45M2wyLjg1LTIuMjIuODEtLjYyeiIgZmlsbD0iI0ZCQkMwNSIvPjxwYXRoIGQ9Ik0xMiA1LjM4YzEuNjIgMCAzLjA2LjU2IDQuMjEgMS42NGwzLjE1LTMuMTVDMTcuNDUgMi4wOSAxNC45NyAxIDEyIDEgNy43IDEgMy45OSAzLjQ3IDIuMTggNy4wN2wzLjY2IDIuODRjLjg3LTIuNiAzLjMtNC41MyA2LjE2LTQuNTN6IiBmaWxsPSIjRUE0MzM1Ii8+PHBhdGggZD0iTTEgMWgyMnYyMkgxeiIgZmlsbD0ibm9uZSIvPjwvc3ZnPg==';

/** The workspace-required sign-in method's refusal code (issue #330). */
const SIGN_IN_METHOD_REQUIRED = 'SIGN_IN_METHOD_REQUIRED';

type Screen = 'form' | 'sent' | 'failed' | 'expired' | 'google-required';

/** The named code a refused send carries, from the auth client's error shape. */
function refusedCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * woc_er1's routing rule, as a pure function so the test reads the decision
 * and not just the markup: a send attempt that came back with the
 * workspace-required code lands on the Google-required screen (issue #330:
 * the copy is honest about what is required); any other error lands on the
 * failure screen; only a send that actually went out announces "Check your
 * email". Better Auth writes the verification record before the send either
 * way, but a link that never left must never be called sent.
 */
export function nextScreenAfterSend(error: unknown): 'sent' | 'failed' | 'google-required' {
  if (refusedCode(error) === SIGN_IN_METHOD_REQUIRED) return 'google-required';
  return error ? 'failed' : 'sent';
}

/**
 * The sign-in screen's four states: form ("Sign in to Pigeon"), sent
 * ("Check your email", only after a send that went out), failed (woc_er1 —
 * a refused or declined send never borrows the success copy), and expired
 * ("That link has expired"). State lives here, not in the URL — an expired
 * link redirects back with ?error=INVALID_TOKEN, and that param is stripped
 * from the address bar the moment it has been read (W-3: it never lingers).
 */
export function SignInScreen({
  next,
  googleEnabled = true,
}: {
  next?: string;
  /**
   * False when the deployment has no Google OAuth credentials: the
   * button and its or divider hide, and email links carry sign-in alone.
   */
  googleEnabled?: boolean;
}) {
  const [screen, setScreen] = useState<Screen>('form');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  // An expired or used link lands back here with ?error=INVALID_TOKEN
  // (Better Auth's errorCallbackURL). Show the expired state, then clean the
  // address bar — refresh must not re-trigger the error forever. The
  // verify door's required-method refusal lands back the same way with
  // ?error=SIGN_IN_METHOD_REQUIRED (issue #330): the link proved the
  // mailbox, but the workspace requires Google, so the screen says so.
  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error === 'INVALID_TOKEN') {
      setScreen('expired');
      window.history.replaceState(null, '', '/sign-in');
    } else if (error === SIGN_IN_METHOD_REQUIRED) {
      setScreen('google-required');
      window.history.replaceState(null, '', '/sign-in');
    }
  }, []);

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    // A malformed address is refused here, client-side, with the prototype's
    // sentence (W-7's words) — before any send is attempted, so "Check your
    // email" is only ever shown for an address a link was actually sent to.
    const malformed = signInAddressError(email);
    if (malformed) {
      setEmailError(malformed);
      return;
    }
    setEmailError(undefined);
    setPending(true);
    const { error } = await authClient.signIn.magicLink({
      email: email.trim(),
      callbackURL: next ?? '/inbox/all',
      errorCallbackURL: '/sign-in',
    });
    setPending(false);
    setScreen(nextScreenAfterSend(error));
  }

  if (screen === 'sent' || screen === 'failed') {
    return screen === 'sent' ? (
      <SignInSent
        email={email}
        onUseDifferentEmail={() => {
          setEmail('');
          setScreen('form');
        }}
      />
    ) : (
      <SignInFailed email={email} next={next} onRetry={() => setScreen('form')} />
    );
  }

  if (screen === 'google-required') {
    return (
      <SignInGoogleRequired
        next={next}
        googleEnabled={googleEnabled}
        onUseDifferentEmail={() => {
          setEmail('');
          setScreen('form');
        }}
      />
    );
  }

  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <Brand />
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">
              {screen === 'expired' ? 'That link has expired' : 'Sign in to Pigeon'}
            </h1>
            <p className="sign-in-line">
              {screen === 'expired'
                ? 'Links work once, for 15 minutes. Send a new one.'
                : "Enter your email and we'll send you a link."}
            </p>
          </div>
          {googleEnabled && (
            <>
              <a
                className="pg-btn pg-btn--secondary pg-btn--lg sign-in-google"
                href={
                  next ? `/api/auth/google?next=${encodeURIComponent(next)}` : '/api/auth/google'
                }
              >
                <img
                  className="sign-in-google-mark"
                  src={GOOGLE_MARK}
                  alt=""
                  aria-hidden="true"
                  width={18}
                  height={18}
                />
                Continue with Google
              </a>
              <p className="sign-in-or" aria-hidden="true">
                or
              </p>
            </>
          )}
          <form noValidate onSubmit={sendLink}>
            <div className="sign-in-field">
              <div className="pg-field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  className="pg-input"
                  type="email"
                  autoComplete="email"
                  name="email"
                  value={email}
                  aria-invalid={emailError ? true : undefined}
                  aria-describedby={emailError ? 'email-error' : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailError) setEmailError(undefined);
                  }}
                />
                {emailError && (
                  <p className="pg-field-error" id="email-error" role="alert">
                    {emailError}
                  </p>
                )}
              </div>
            </div>
            <div className="sign-in-submit">
              <button className="pg-btn pg-btn--lg" type="submit" disabled={pending}>
                {screen === 'expired' ? 'Send a new link' : 'Send link'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

/**
 * The success state, shown only after a send that actually went out (any
 * address — known or not, the verification record exists and the user is
 * created on verify). The prototype's words, unchanged.
 */
export function SignInSent({
  email,
  onUseDifferentEmail,
}: {
  email: string;
  onUseDifferentEmail: () => void;
}) {
  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <Brand />
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">Check your email</h1>
            <p className="sign-in-line">
              We sent a link to {email}. It works once, for 15 minutes.
            </p>
          </div>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onUseDifferentEmail();
            }}
          >
            <button className="pg-btn pg-btn--quiet" type="submit">
              Use a different email
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

/**
 * woc_er1's failure state: the send did not go out, so the screen says what
 * happened and offers the two ways forward (retry, or Google) — never the
 * success copy. The email stays in the form, so Try again is a genuine
 * one-tap retry. The words are the build owner's Dec 9 wording (Q-5: no em
 * dash, no double telling).
 */
export function SignInFailed({
  email,
  next,
  onRetry,
  googleEnabled = true,
}: {
  email: string;
  next?: string;
  onRetry: () => void;
  /** Same rule as SignInScreen: no credentials, no Google offer. */
  googleEnabled?: boolean;
}) {
  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <Brand />
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">The email didn’t send</h1>
            <p className="sign-in-line">
              {googleEnabled
                ? `The email to ${email} didn’t send. Try again, or continue with Google.`
                : `The email to ${email} didn’t send. Try again.`}
            </p>
          </div>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onRetry();
            }}
          >
            <button className="pg-btn pg-btn--lg" type="submit">
              Try again
            </button>
          </form>
          {googleEnabled && (
            <>
              <p className="sign-in-or" aria-hidden="true">
                or
              </p>
              <a
                className="pg-btn pg-btn--secondary pg-btn--lg sign-in-google"
                href={
                  next ? `/api/auth/google?next=${encodeURIComponent(next)}` : '/api/auth/google'
                }
              >
                <img
                  className="sign-in-google-mark"
                  src={GOOGLE_MARK}
                  alt=""
                  aria-hidden="true"
                  width={18}
                  height={18}
                />
                Continue with Google
              </a>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * The workspace-required state (issue #330): the workspace's owner has
 * required Google sign-in, so the email form refuses with what is
 * required instead of pretending the link went out. The Google button
 * leads; "Use a different email" returns to the form for a person whose
 * other address sits in a workspace with no requirement.
 */
export function SignInGoogleRequired({
  next,
  onUseDifferentEmail,
  googleEnabled = true,
}: {
  next?: string;
  onUseDifferentEmail: () => void;
  /** Same rule as SignInScreen: no credentials, no Google offer. */
  googleEnabled?: boolean;
}) {
  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <Brand />
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">Sign in with Google</h1>
            <p className="sign-in-line">
              This workspace requires signing in with Google. Email sign-in links are turned off for
              it.
            </p>
          </div>
          {googleEnabled && (
            <a
              className="pg-btn pg-btn--secondary pg-btn--lg sign-in-google"
              href={next ? `/api/auth/google?next=${encodeURIComponent(next)}` : '/api/auth/google'}
            >
              <img
                className="sign-in-google-mark"
                src={GOOGLE_MARK}
                alt=""
                aria-hidden="true"
                width={18}
                height={18}
              />
              Continue with Google
            </a>
          )}
          <p className="sign-in-or" aria-hidden="true">
            or
          </p>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onUseDifferentEmail();
            }}
          >
            <button className="pg-btn pg-btn--quiet" type="submit">
              Use a different email
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

function Brand() {
  return (
    <div className="sign-in-brand">
      <PigeonMark onInk={false} />
      <span className="pg-wordmark">pigeon</span>
    </div>
  );
}
