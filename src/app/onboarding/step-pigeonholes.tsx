import { useEffect, useState } from 'react';

import { Button } from '@design/components/Button';
import { runSetupReadAction } from './actions';
import { StepEyebrow } from './setup-wizard';
import type { SortRead } from '@/core/setup/service';
import { setupReadPartialWords } from '@/core/shared/error-words';
import { runAction } from '@/core/shared/run-action';

interface StepPigeonholesProps {
  read: SortRead | null;
  readError?: string;
  connected: boolean;
  pending: boolean;
  onBack: () => void;
  onContinue: () => void;
}

export function StepPigeonholes(props: StepPigeonholesProps) {
  // The read runs on demand, not in the page render (the /onboarding 504,
  // T7, 2026-12-08): a real read is tens of seconds of model calls, so the
  // card asks for it when the step mounts and shows its progress meanwhile.
  // A failure is a sentence, not a crashed step; the read retries on the
  // next mount.
  const [read, setRead] = useState<SortRead | null>(null);
  const [readError, setReadError] = useState<string | undefined>(props.readError);
  const [notConnected, setNotConnected] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    if (!props.connected || read || readError) return;
    let cancelled = false;
    setReading(true);
    // woc_er5: the shared runner turns an unexpected throw into the one
    // beside-the-control sentence; the action's own refusal words ride
    // the envelope through.
    runAction(() => runSetupReadAction())
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setRead(result.read);
        else {
          setReadError(result.error);
          setNotConnected(result.notConnected === true);
        }
      })
      .finally(() => {
        if (!cancelled) setReading(false);
      });
    return () => {
      cancelled = true;
    };
    // Run once per mount; the gates above decide whether anything runs.
  }, []);

  const shownRead = props.read ?? read;
  // woc_er6: a timed-out read's honest total is what the mailbox actually
  // held. The read knows it stopped early; the mailbox count comes from the
  // last fetch, which the service stashes on the read when that happens.
  const readTotal = shownRead?.mailboxTotal ?? shownRead?.sorted ?? 0;
  return (
    <>
      <StepEyebrow n={2} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        {shownRead
          ? shownRead.stoppedEarly
            ? `Ami sorted ${shownRead.sorted} of your messages.`
            : `Ami read your last ${shownRead.sorted} messages.`
          : 'Ami sorts your mail into pigeonholes.'}
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        Here&rsquo;s how they sort. Rename, merge, or add pigeonholes whenever you like.
      </p>
      {shownRead ? null : props.connected && !readError ? (
        <p className="pg-t-meta" role="status">
          {reading
            ? 'Ami is reading your last messages. This can take half a minute.'
            : 'Ami is about to read your last messages.'}
        </p>
      ) : null}
      {readError && !notConnected && (
        <p className="ob-step-error" role="alert">
          {readError}
        </p>
      )}
      {(!props.connected || notConnected) && (
        <p className="pg-t-meta ob-address-note">
          Connect your support inbox in step 1 and Ami&rsquo;s read shows here.
        </p>
      )}
      {shownRead && (
        <div className="ob-scan">
          {shownRead.stoppedEarly ? (
            <p className="ob-step-error" role="status">
              {setupReadPartialWords(shownRead.sorted, readTotal)}
            </p>
          ) : null}
          {shownRead.tallies.map((tally) => (
            <div className="ob-scan-row" key={tally.pigeonholeId}>
              <span className="pg-t-meta">{tally.pigeonholeName}</span>
              <span className="ob-scan-bar" aria-hidden="true">
                <i
                  style={{
                    width: `${Math.round((tally.count / Math.max(shownRead.sorted, 1)) * 100)}%`,
                  }}
                />
              </span>
              <span className="pg-t-meta ob-scan-count">{tally.count}</span>
            </div>
          ))}
        </div>
      )}
      <div className="ob-step-actions">
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onBack}>
          Back
        </Button>
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onContinue}>
          Continue
        </Button>
      </div>
    </>
  );
}
