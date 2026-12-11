'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import { deviceHint, deviceHintSentence } from './device-hint';
import type { ActionResult } from '@/core/shared/action-result';
import { browserViewerZone } from '@/core/shared/viewer-zone';
import {
  DELETE_ACCOUNT_CONFIRM,
  DELETE_ACCOUNT_MISMATCH,
  deleteAccountFieldLabel,
  deleteAccountTitle,
  deleteAccountWords,
  soleOwnerRefusal,
  workspaceNameMatches,
} from '@/core/account/deletion';
import { sessionStartedAt } from './view';
import './security.css';

/** The sessions rows the page hands over, starts as raw instants (ISO). */
interface SecurityScreenSession {
  id: string;
  /** The session's user agent; the hint parser's input. */
  userAgent: string | null;
  ipAddress: string | null;
  /** The session's start (ISO), drawn in the screen's active zone. */
  startedAt: string;
}

export interface SecurityScreenProps {
  /** Whether two-step verification is armed for the signed-in person. */
  twoFactorEnabled: boolean;
  /** The session this browser is using, marked "This device". */
  currentSessionId: string;
  sessions: SecurityScreenSession[];
  /**
   * The request header's zone (TZ-1): the zone the first render's clocks
   * draw in, so hydration matches; the screen adopts the browser's own
   * zone after mount, the security log's pattern.
   */
  timeZone: string;
  /**
   * The owner-gated security log's entry point (the #331 walk's placement
   * finding): undefined for members, since the log itself refuses them and
   * a dead link teaches the wrong lesson.
   */
  securityLogHref?: string;
  /** The app edge's server actions, passed so features import no app code. */
  startEnrollment: () => Promise<ActionResult<TotpEnrollmentData>>;
  confirmEnrollment: (input: { code: string }) => Promise<ActionResult<null>>;
  disableTwoFactor: (input: { code: string }) => Promise<ActionResult<null>>;
  revokeSession: (input: { sessionId: string }) => Promise<ActionResult<null>>;
  /**
   * The account deletion act (issue #332, reachable after the checker
   * walk found it on no signed-in surface). The card renders for every
   * signed-in person: a sole owner sees the refusal sentence where the
   * confirm button would be, so the refusal state is walkable; the
   * server checks the gate again either way.
   */
  deleteAccount: {
    /** The signed-into workspace's name: what the typed confirmation asks for. */
    workspaceName: string;
    /** How many workspaces the person belongs to: the body words' scope. */
    workspaceCount: number;
    /** Whether the person is the only owner of any workspace today. */
    soleOwner: boolean;
    run: (input: { typedName: string }) => Promise<ActionResult<null>>;
  };
}

/** What the start action hands back: the enrollment materials. */
export interface TotpEnrollmentData {
  totpUri: string;
  qrDataUrl: string;
  backupCodes: string[];
}

/**
 * The sign-in and sessions screen (issue #330). Two cards:
 *
 * "Two-step verification" — off, a "Turn on" button starts the
 * authenticator-app enrollment (QR code, the setup key, the backup codes
 * shown once, and a confirming code field); on, a code field and "Turn
 * off", which re-auths: the action verifies the current code before
 * Better Auth's disable endpoint runs.
 *
 * "Your sessions" — one row per active session, the device it names, the
 * address it came from, when it started, and "End session" per row. The
 * row for this browser is marked "This device"; the others' browsers are
 * signed out on their next request.
 */
export function SecurityScreen({
  timeZone,
  securityLogHref,
  twoFactorEnabled,
  currentSessionId,
  sessions,
  startEnrollment,
  confirmEnrollment,
  disableTwoFactor,
  revokeSession,
  deleteAccount,
}: SecurityScreenProps) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(twoFactorEnabled);
  const [enrollment, setEnrollment] = useState<TotpEnrollmentData | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // TZ-1, the security log's pattern: the clocks start in the request
  // header's zone so hydration matches, then adopt the browser's own zone
  // after mount.
  const [zone, setZone] = useState(timeZone);
  useEffect(() => {
    const browserZone = browserViewerZone();
    if (browserZone === null || browserZone === timeZone) return;
    setZone(browserZone);
  }, [timeZone]);
  const codeId = 'security-totp-code';

  const start = async () => {
    setWorking(true);
    try {
      const result = await startEnrollment();
      if (!result.ok) {
        setCodeError(result.error);
        return;
      }
      setCodeError(null);
      setEnrollment(result.data);
    } catch {
      // The action is written never to throw; a thrown error (a network
      // cut mid-request) must still surface, not vanish.
      setCodeError('Pigeon could not start two-step verification. Try again.');
    } finally {
      setWorking(false);
    }
  };

  const confirm = async () => {
    setWorking(true);
    try {
      const result = await confirmEnrollment({ code });
      if (!result.ok) {
        setCodeError(result.error);
        return;
      }
      // Armed: the enrollment materials have done their job.
      setEnrollment(null);
      setCode('');
      setCodeError(null);
      setEnabled(true);
      router.refresh();
    } finally {
      setWorking(false);
    }
  };

  const turnOff = async () => {
    setWorking(true);
    try {
      const result = await disableTwoFactor({ code });
      if (!result.ok) {
        setCodeError(result.error);
        return;
      }
      setCode('');
      setCodeError(null);
      setEnabled(false);
      router.refresh();
    } finally {
      setWorking(false);
    }
  };

  const endSession = async (sessionId: string) => {
    const result = await revokeSession({ sessionId });
    if (!result.ok) {
      setCodeError(result.error);
      return;
    }
    router.refresh();
  };

  return (
    <section className="security">
      <h1 className="pg-t-page">Sign-in and sessions</h1>
      <Card>
        <h2 className="pg-t-heading">Two-step verification</h2>
        {enabled ? (
          <>
            <p className="security-copy">
              On. Signing in asks for a code from your authenticator app, after your email link or
              Google sign-in.
            </p>
            <Field
              label="Current authenticator code"
              id={codeId}
              state={codeError ? 'error' : 'default'}
              error={codeError ?? undefined}
            >
              <input
                id={codeId}
                className="pg-input"
                value={code}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                aria-invalid={codeError ? true : undefined}
                onChange={(event) => setCode(event.target.value)}
              />
            </Field>
            <div className="security-actions">
              <Button tone="quiet" onClick={() => setCode('')}>
                Cancel
              </Button>
              <Button tone="secondary" onClick={() => void turnOff()} disabled={working}>
                Turn off
              </Button>
            </div>
          </>
        ) : enrollment ? (
          <TotpEnrollmentPanel
            enrollment={enrollment}
            code={code}
            codeId={codeId}
            codeError={codeError}
            working={working}
            onCodeChange={setCode}
            onCancel={() => setEnrollment(null)}
            onConfirm={() => void confirm()}
          />
        ) : (
          <>
            <p className="security-copy">
              Off. Turn it on and signing in asks for a code from an authenticator app, after your
              email link or Google sign-in.
            </p>
            {/* A failed start is shown here too: in the off state there is
                no field to carry the error line, and a silent button taught
                the first checker walk nothing (the F1 drift). */}
            {codeError && (
              <p className="pg-field-error" role="alert">
                {codeError}
              </p>
            )}
            <div className="security-actions">
              <Button onClick={() => void start()} disabled={working}>
                Turn on
              </Button>
            </div>
          </>
        )}
      </Card>
      <Card>
        <h2 className="pg-t-heading">Your sessions</h2>
        <p className="security-copy">
          Places you are signed in. Ending a session signs that browser out the next time it does
          anything.
        </p>
        <ul className="security-sessions">
          {sessions.map((session) => (
            <li key={session.id} className="security-session">
              <div>
                <span className="security-session-device">
                  {deviceHintSentence(deviceHint(session.userAgent))}
                </span>
                {session.id === currentSessionId && (
                  <span className="security-session-badge">This device</span>
                )}
                <span className="security-session-meta">
                  {session.ipAddress ?? 'Unknown address'} · started{' '}
                  {sessionStartedAt(new Date(session.startedAt), zone)}
                </span>
              </div>
              {session.id !== currentSessionId && (
                <Button tone="quiet" onClick={() => void endSession(session.id)} disabled={working}>
                  End session
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      {securityLogHref && (
        <p className="security-log-link">
          <Link href={securityLogHref}>View the security log</Link>
        </p>
      )}
      {deleteAccount && (
        <DeleteAccountCard
          workspaceName={deleteAccount.workspaceName}
          workspaceCount={deleteAccount.workspaceCount}
          soleOwner={deleteAccount.soleOwner}
          run={deleteAccount.run}
        />
      )}
    </section>
  );
}

/** The setup key inside an otpauth URI, for hand entry. */
function secretFromUri(totpUri: string): string {
  const secret = new URL(totpUri).searchParams.get('secret');
  return secret ?? totpUri;
}

interface TotpEnrollmentPanelProps {
  enrollment: TotpEnrollmentData;
  code: string;
  codeId: string;
  codeError: string | null;
  working: boolean;
  onCodeChange: (code: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * The enrollment state's panel (issue #330): the QR the authenticator app
 * scans, the setup key for hand entry, the backup codes shown exactly
 * once, and the confirming code field.
 */
export function TotpEnrollmentPanel({
  enrollment,
  code,
  codeId,
  codeError,
  working,
  onCodeChange,
  onCancel,
  onConfirm,
}: TotpEnrollmentPanelProps) {
  return (
    <>
      <p className="security-copy">
        Scan this code with your authenticator app, then enter the code it shows to finish.
      </p>
      {/* The QR is a data URL the action generated server-side. */}
      <img
        src={enrollment.qrDataUrl}
        alt="QR code for your authenticator app"
        width={180}
        height={180}
      />
      <p className="security-copy">
        Or enter this setup key by hand:{' '}
        <code className="security-key">{secretFromUri(enrollment.totpUri)}</code>
      </p>
      <p className="security-copy">
        Save these backup codes somewhere safe. Each one signs you in once if you lose your
        authenticator. They are shown only this once.
      </p>
      <ul className="security-backup-codes" aria-label="Backup codes">
        {enrollment.backupCodes.map((backupCode) => (
          <li key={backupCode}>{backupCode}</li>
        ))}
      </ul>
      <Field
        label="Code from your authenticator app"
        id={codeId}
        state={codeError ? 'error' : 'default'}
        error={codeError ?? undefined}
      >
        <input
          id={codeId}
          className="pg-input"
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          aria-invalid={codeError ? true : undefined}
          onChange={(event) => onCodeChange(event.target.value)}
        />
      </Field>
      <div className="security-actions">
        <Button tone="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onConfirm} disabled={working}>
          Finish
        </Button>
      </div>
    </>
  );
}

/**
 * The account deletion card (issue #332): the one destructive act a
 * person holds over their own account, quiet at the foot of the security
 * hub. It renders for every signed-in person (the checker walk's
 * reachability finding), and a sole owner sees the refusal sentence on
 * the card itself, so the refusal state is walkable. The dialog's words
 * come from the deletion core so the card and the server's gate draw the
 * same sentences; typing the workspace's name arms the confirm button,
 * and the server checks the match again.
 */
function DeleteAccountCard({
  workspaceName,
  workspaceCount,
  soleOwner,
  run,
}: {
  workspaceName: string;
  workspaceCount: number;
  /** Whether the person is the only owner of any workspace today. */
  soleOwner: boolean;
  run: (input: { typedName: string }) => Promise<ActionResult<null>>;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fieldId = 'delete-account-confirm';
  const matches = workspaceNameMatches(typed, workspaceName);

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const result = await run({ typedName: typed });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // The account is gone, this session with it: a full navigation,
      // not a refresh, so the signed-out root sends the browser to
      // sign-in instead of re-rendering a page that no longer exists.
      window.location.assign('/');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <h2 className="pg-t-heading">Delete your account</h2>
        <p className="security-copy">
          Deletes your sign-in, your sessions and your membership here. Your account stays in every
          workspace where someone else can hold the owner role, and a sole owner cannot leave until
          they have handed the role over.
        </p>
        {/* The refusal state on the card (the walk's finding): a sole
            owner reads why the act is closed instead of finding nothing. */}
        {soleOwner && (
          <p className="pg-field-error" role="alert">
            {soleOwnerRefusal(workspaceName)}
          </p>
        )}
        <div className="security-actions">
          <Button
            tone="quiet"
            onClick={() => setOpen(true)}
            disabled={soleOwner}
            aria-disabled={soleOwner ? true : undefined}
          >
            Delete your account
          </Button>
        </div>
      </Card>
      {open && (
        <>
          <DialogScrim />
          <Dialog
            title={deleteAccountTitle()}
            alert
            // Escape closes an alert exactly as Cancel does (the Dec 9
            // decision): the library owns the gesture, the card owns the
            // state it closes.
            onClose={() => setOpen(false)}
            actions={
              <>
                <Button tone="quiet" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => void deleteAccount()} disabled={!matches || deleting}>
                  {DELETE_ACCOUNT_CONFIRM}
                </Button>
              </>
            }
          >
            <p>{deleteAccountWords(workspaceName, workspaceCount)}</p>
            <Field
              label={deleteAccountFieldLabel(workspaceName)}
              id={fieldId}
              state={error ? 'error' : 'default'}
              error={error ?? undefined}
            >
              <input
                id={fieldId}
                className="pg-input"
                value={typed}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setError(null);
                }}
              />
            </Field>
            {error ? null : (
              <p id={`${fieldId}-note`} style={{ color: 'var(--text-secondary)', margin: 0 }}>
                {DELETE_ACCOUNT_MISMATCH}
              </p>
            )}
          </Dialog>
        </>
      )}
    </>
  );
}
