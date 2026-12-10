import { useEffect, useState } from 'react';

import { Button } from '@design/components/Button';
import { Field } from '@design/components/Field';
import { fetchRecentMailPreviewAction } from './actions';
import { RecentMailPreview, type MailPreviewState } from './step-inbox-preview';
import { StepEyebrow } from './setup-wizard';
import type { PastMailChoice } from '@/core/setup/service';
import { runAction } from '@/core/shared/run-action';

const PAST_MAIL_OPTIONS: { value: PastMailChoice; label: string; note: string }[] = [
  {
    value: 'from_now_on',
    label: 'From now on',
    note: 'Only mail that arrives after connecting becomes conversations.',
  },
  {
    value: 'last_7_days',
    label: 'Last 7 days',
    note: 'Also bring in the last week\u2019s mail. Ami sorts it and replies to none of it.',
  },
  {
    value: 'last_30_days',
    label: 'Last 30 days',
    note: 'Also bring in the last month\u2019s mail, up to 200 messages. Ami replies to none of it.',
  },
];

interface StepInboxProps {
  address: string;
  setAddress: (value: string) => void;
  addressError?: string;
  connected: boolean;
  connectedNotice: boolean;
  consentError?: string;
  /** The mailbox's own address — the account that actually consented. */
  connectedAccount?: string | null;
  pastChoice: PastMailChoice;
  setPastChoice: (value: PastMailChoice) => void;
  pending: boolean;
  onConnect: () => void;
  onContinue: () => void;
  onSkip: () => void;
}

export function StepInbox(props: StepInboxProps) {
  // The past-mail preview runs on demand, not in the page render (the same
  // shape as step 2's read, the /onboarding 504, T7, 2026-12-08): when the
  // step mounts connected, the action fetches the mailbox's real recent
  // messages — never persisted — and the list shows them. Every outcome is
  // an honest state: rows, empty, or a failure sentence (the hardcoded
  // Bird Seed sample rows, 2026-12-09, are gone).
  const [preview, setPreview] = useState<MailPreviewState>({ phase: 'loading' });
  useEffect(() => {
    if (!props.connected) return;
    let cancelled = false;
    // woc_er5: the shared runner turns an unexpected throw into the one
    // beside-the-control sentence — never a crash, never a made-up row.
    runAction(() => fetchRecentMailPreviewAction())
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setPreview(
            result.data.messages.length
              ? { phase: 'ready', rows: result.data.messages }
              : { phase: 'empty' },
          );
        } else {
          setPreview({ phase: 'failed' });
        }
      })
      .catch(() => {
        // Unreachable through the runner; kept honest: the failed state's
        // sentence renders, never a crash.
        if (!cancelled) setPreview({ phase: 'failed' });
      });
    return () => {
      cancelled = true;
    };
    // Run once per mount; `connected` decides whether anything runs.
  }, []);

  return (
    <>
      <StepEyebrow n={1} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        Where do your customers write to you?
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        Connect the address and Ami starts by reading, not replying.
      </p>
      {props.consentError && (
        <p className="ob-step-error" role="alert">
          {props.consentError}
        </p>
      )}
      <Field
        id="support-address"
        label="Support address"
        state={props.addressError ? 'error' : 'default'}
        error={props.addressError}
      >
        <input
          id="support-address"
          className="pg-input"
          type="email"
          placeholder="support@yourcompany.com"
          value={props.address}
          onChange={(event) => props.setAddress(event.target.value)}
        />
      </Field>
      {!props.connected ? (
        <>
          <div className="ob-address-actions">
            <Button size="lg" disabled={props.pending} onClick={props.onConnect}>
              Connect Gmail
            </Button>
            <span className="pg-t-meta ob-address-note">
              Read and send only for this one address.
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="ob-address-actions">
            <span className="ob-connector-state">Gmail connected</span>
            {/* The connected account's own address (2026-12-09): a
                wrong-account connect must be readable right here, not only
                on /connectors. When the row carries no account (a tokenless
                row), the note stays generic. */}
            <span className="pg-t-meta ob-address-note">
              {props.connectedAccount
                ? `Reading ${props.connectedAccount}.`
                : 'Looking for your recent messages.'}
            </span>
          </div>
          {props.connectedNotice && (
            <p className="pg-t-meta">Gmail connected. Choose what Ami reads first, below.</p>
          )}
          <section className="ob-history" aria-label="Your past mail">
            <p className="ob-history-heading">Bring in past mail?</p>
            <RecentMailPreview state={preview} />
            <fieldset className="ob-choices">
              <legend className="pg-visually-hidden">Your past mail</legend>
              {PAST_MAIL_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="pg-choice"
                  aria-pressed={props.pastChoice === option.value}
                  onClick={() => props.setPastChoice(option.value)}
                >
                  <b>{option.label}</b>
                  <span>{option.note}</span>
                </button>
              ))}
            </fieldset>
          </section>
        </>
      )}
      <hr className="ob-rule" />
      <p className="pg-t-meta ob-pills-lead">
        More places messages can land. Add them now or later.
      </p>
      <div className="ob-pills">
        <Button tone="secondary" disabled>
          Slack shared channels
        </Button>
        <Button tone="secondary" disabled>
          Chat widget
        </Button>
      </div>
      <div className="ob-step-actions">
        <span className="ob-hidden-control" aria-hidden="true">
          <Button tone="secondary" size="lg" disabled>
            Back
          </Button>
        </span>
        {props.connected ? (
          <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onContinue}>
            Continue
          </Button>
        ) : (
          <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onSkip}>
            Skip for now
          </Button>
        )}
      </div>
    </>
  );
}
