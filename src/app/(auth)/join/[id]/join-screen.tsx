'use client';

import { useFormStatus } from 'react-dom';

import { acceptInvitationAction, joinInvitationAction } from './accept-join-action';

export type JoinScreenState =
  /** Signed out: the prototype's invite-accept screen (W-79). */
  | 'signed-out'
  /** The sign-in email has just been sent to the invited address. */
  | 'link-sent'
  /** Signed in as the invited address: one click joins. */
  | 'ready'
  /** Used, expired, or unknown id: the prototype's invite-expired screen. */
  | 'unusable'
  /** The workspace has no open seat (B-4); the invitation stays live. */
  | 'full'
  /** Signed in as someone other than the invited address. */
  | 'mismatch';

/**
 * The join screen (W-79), the emails prototype's two states word for word.
 * Signed in, one click joins (W-61). Signed out, the click sends the
 * invited address a single-use sign-in link — the email proves the
 * address, the id on the page never could — and the screen asks the
 * person to check their email.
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

  if (state === 'full') {
    return (
      <main className="sign-in">
        <div className="sign-in-card">
          <Brand />
          <div className="pg-card">
            <div className="sign-in-outcome" role="status" aria-live="polite">
              <h1 className="sign-in-title">This workspace is out of seats</h1>
              <p className="sign-in-line">
                {inviterName
                  ? ` Ask ${inviterName}, who invited you, to open a seat, then come back.`
                  : ' Ask the person who invited you to open a seat, then come back.'}
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (state === 'link-sent') {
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
            <p className="join-signin-line">
              Already joined? <a href="/sign-in">Sign in</a>
            </p>
          </div>
        </div>
      </main>
    );
  }

  const title = `Join ${workspaceName ?? 'the team'} on Pigeon`;
  // Signed in, the click accepts directly; signed out, it sends the invited
  // address a single-use sign-in link.
  const joinAction =
    state === 'ready'
      ? acceptInvitationAction.bind(null, invitationId)
      : joinInvitationAction.bind(null, invitationId);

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
          <form action={joinAction}>
            <JoinButton label={`Join ${workspaceName ?? 'the team'}`} />
          </form>
          <p className="sign-in-or" aria-hidden="true">
            or
          </p>
          <a
            className="pg-btn pg-btn--secondary pg-btn--lg"
            href={`/api/auth/google?next=${encodeURIComponent(`/join/${invitationId}`)}`}
          >
            Join with Google
          </a>
        </div>
      </div>
    </main>
  );
}

/**
 * The submit button reads its own pending state from the enclosing form
 * (useFormStatus), so the click's feedback — the disabled, pressed label —
 * comes from the real action, not a guess.
 */
function JoinButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="pg-btn pg-btn--lg" type="submit" disabled={pending} aria-busy={pending}>
      {pending ? 'Joining…' : label}
    </button>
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
