'use client';

import { useState } from 'react';

import { authClient } from '@/auth/client';

import { acceptInvitationAction } from './accept-join-action';

export type JoinScreenState =
  /** Signed out: the prototype's invite-accept screen (W-79). */
  | 'signed-out'
  /** Signed in as the invited address: one click joins. */
  | 'ready'
  /** Used, expired, or unknown id: the prototype's invite-expired screen. */
  | 'unusable'
  /** Signed in as someone other than the invited address. */
  | 'mismatch';

/**
 * The join screen (W-79), the emails prototype's two states word for word.
 * Signed out, "Join Bird Seed" starts the magic-link flow with this page as
 * its callback: coming back signed in, the same button accepts the
 * invitation. "Join with Google" hands the same callback to the OAuth route.
 */
export function JoinScreen({
  state,
  invitationId,
  inviterName,
  email,
  workspaceName,
}: {
  state: JoinScreenState;
  invitationId: string;
  inviterName?: string | null;
  email?: string;
  workspaceName?: string;
}) {
  const [pending, setPending] = useState(false);

  if (state === 'unusable') {
    return (
      <main className="sign-in">
        <div className="sign-in-card">
          <Brand />
          <div className="pg-card">
            <div className="sign-in-outcome" role="status" aria-live="polite">
              <h1 className="sign-in-title">This invitation can&apos;t be used</h1>
              <p className="sign-in-line">
                It was already used or has expired.
                {inviterName
                  ? ` Ask ${inviterName}, who invited you, for a new one.`
                  : ' Ask the person who invited you for a new one.'}
              </p>
            </div>
            <p className="join-signin-line">
              Already joined? <a href="/sign-in">Sign in</a>
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (state === 'mismatch') {
    return (
      <main className="sign-in">
        <div className="sign-in-card">
          <Brand />
          <div className="pg-card">
            <div className="sign-in-outcome" role="status" aria-live="polite">
              <h1 className="sign-in-title">This invitation can&apos;t be used</h1>
              <p className="sign-in-line">
                It was sent to {email}. Sign in as {email} to join
                {inviterName
                  ? ` — ask ${inviterName} to send it again if the address is wrong.`
                  : '.'}
              </p>
            </div>
            <p className="join-signin-line">
              Already joined? <a href="/sign-in">Sign in</a>
            </p>
          </div>
        </div>
      </main>
    );
  }

  async function joinWithLink() {
    if (pending) return;
    setPending(true);
    await authClient.signIn.magicLink({
      email: email ?? '',
      callbackURL: `/join/${invitationId}`,
      errorCallbackURL: `/join/${invitationId}`,
    });
    setPending(false);
  }

  const title = `Join ${workspaceName ?? 'the team'} on Pigeon`;

  return (
    <main className="sign-in">
      <div className="sign-in-card">
        <Brand />
        <div className="pg-card">
          <div className="sign-in-outcome" role="status" aria-live="polite">
            <h1 className="sign-in-title">{title}</h1>
            <p className="sign-in-line">
              {inviterName ?? 'A teammate'} invited you to answer {workspaceName ?? 'the workspace'}
              &apos;s customers together. This invitation is for <b>{email}</b>.
            </p>
          </div>
          {state === 'ready' ? (
            <form action={acceptInvitationAction.bind(null, invitationId)}>
              <button className="pg-btn pg-btn--lg" type="submit" disabled={pending}>
                Join {workspaceName ?? 'the team'}
              </button>
            </form>
          ) : (
            <>
              <button
                className="pg-btn pg-btn--lg"
                type="button"
                disabled={pending}
                onClick={joinWithLink}
              >
                Join {workspaceName ?? 'the team'}
              </button>
              <p className="sign-in-or" aria-hidden="true">
                or
              </p>
              <a
                className="pg-btn pg-btn--secondary pg-btn--lg"
                href={`/api/auth/google?next=${encodeURIComponent(`/join/${invitationId}`)}`}
              >
                Join with Google
              </a>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

/** The wordmark block, shared with the sign-in screen's chrome. */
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
