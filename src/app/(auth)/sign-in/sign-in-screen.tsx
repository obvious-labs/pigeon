'use client';

import { useEffect, useState } from 'react';

import { authClient } from '@/auth/client';
import { signInAddressError } from '@/core/setup/validation';

const GOOGLE_MARK =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgd2lkdGg9IjI0Ij48cGF0aCBkPSJNMjIuNTYgMTIuMjVjMC0uNzgtLjA3LTEuNTMtLjItMi4yNUgxMnY0LjI2aDUuOTJjLS4yNiAxLjM3LTEuMDQgMi41My0yLjIxIDMuMzF2Mi43N2gzLjU3YzIuMDgtMS45MiAzLjI4LTQuNzQgMy4yOC04LjA5eiIgZmlsbD0iIzQyODVGNCIvPjxwYXRoIGQ9Ik0xMiAyM2MyLjk3IDAgNS40Ni0uOTggNy4yOC0yLjY2bC0zLjU3LTIuNzdjLS45OC42Ni0yLjIzIDEuMDYtMy43MSAxLjA2LTIuODYgMC01LjI5LTEuOTMtNi4xNi00LjUzSDIuMTh2Mi44NEMzLjk5IDIwLjUzIDcuNyAyMyAxMiAyM3oiIGZpbGw9IiMzNEE4NTMiLz48cGF0aCBkPSJNNS44NCAxNC4wOWMtLjIyLS42Ni0uMzUtMS4zNi0uMzUtMi4wOXMuMTMtMS40My4zNS0yLjA5VjcuMDdIMi4xOEMxLjQzIDguNTUgMSAxMC4yMiAxIDEycy40MyAzLjQ1IDEuMTggNC45M2wyLjg1LTIuMjIuODEtLjYyeiIgZmlsbD0iI0ZCQkMwNSIvPjxwYXRoIGQ9Ik0xMiA1LjM4YzEuNjIgMCAzLjA2LjU2IDQuMjEgMS42NGwzLjE1LTMuMTVDMTcuNDUgMi4wOSAxNC45NyAxIDEyIDEgNy43IDEgMy45OSAzLjQ3IDIuMTggNy4wN2wzLjY2IDIuODRjLjg3LTIuNiAzLjMtNC41MyA2LjE2LTQuNTN6IiBmaWxsPSIjRUE0MzM1Ii8+PHBhdGggZD0iTTEgMWgyMnYyMkgxeiIgZmlsbD0ibm9uZSIvPjwvc3ZnPg==';

type Screen = 'form' | 'sent' | 'expired';

/**
 * The sign-in screen, the first-run prototype's three states word for word:
 * form ("Sign in to Pigeon"), sent ("Check your email"), and expired ("That
 * link has expired"). State lives here, not in the URL — an expired link
 * redirects back with ?error=INVALID_TOKEN, and that param is stripped from
 * the address bar the moment it has been read (W-3: it never lingers).
 */
export function SignInScreen({ next }: { next?: string }) {
  const [screen, setScreen] = useState<Screen>('form');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  // An expired or used link lands back here with ?error=INVALID_TOKEN
  // (Better Auth's errorCallbackURL). Show the expired state, then clean the
  // address bar — refresh must not re-trigger the error forever.
  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error === 'INVALID_TOKEN') {
      setScreen('expired');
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
    if (error) {
      // Same screen and email for every address (W-3): a refused send is
      // still "Check your email" — the verification record exists either way,
      // and the error path is logged server-side, never shown here.
      setScreen('sent');
      return;
    }
    setScreen('sent');
  }

  if (screen === 'sent') {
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
                setEmail('');
                setScreen('form');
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
          <p className="sign-in-or" aria-hidden="true">
            or
          </p>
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

function Brand() {
  return (
    <div className="sign-in-brand">
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        width={28}
        height={28}
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="18" cy="20" r="14" fill="var(--ink)" />
        <path d="M30 16 L39 20 L30 24 Z" fill="var(--ink)" />
        <circle cx="21" cy="17" r="4.5" fill="var(--orange)" />
        <circle cx="21" cy="17" r="2" fill="var(--ink)" />
      </svg>
      <span className="pg-wordmark">pigeon</span>
    </div>
  );
}
