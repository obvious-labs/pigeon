'use client';

import { useEffect, useRef, useState } from 'react';

import { signOutAction } from '../(app)/sign-out-action';
import { Button } from '../../../design/system/components/Button';
import { Marker } from '../../../design/system/components/Marker';
import { Segmented } from '../../../design/system/components/Segmented';
import { Field } from '../../../design/system/components/Field';
import {
  goToStepAction,
  releaseAction,
  runSetupReadAction,
  savePastMailChoiceAction,
  setAutonomyAction,
  startConsentAction,
  type ActionResult,
} from './actions';
import type { AutonomyLevel, PastMailChoice, SortRead } from '@/core/setup/service';
import { SETUP_STEPS } from '@/core/setup/service';
import { isDoneScreen, leashSentence } from './wizard-view';

/**
 * The setup wizard, the first-run prototype's four steps word for word
 * (W-6..W-9): Your inbox, Pigeonholes, Connectors, The leash, then the
 * "All set" release screen. The server owns the state — the persisted step,
 * the connection, the read, the leash — so a reload renders the same row;
 * this component is the form logic and the click paths on top of it.
 */

export interface SetupWizardProps {
  step: 1 | 2 | 3 | 4;
  finished: boolean;
  /** The account menu's Replay setup opens the wizard on what it saved. */
  replay: boolean;
  /** Set by ?released=1: the release just landed (see wizard-view.ts). */
  released: boolean;
  connected: boolean;
  /** Set when the consent trip just landed back here (?connected=1). */
  connectedNotice: boolean;
  /** The callback's sentence when the consent trip failed (?error=…). */
  consentError?: string;
  /**
   * The connected mailbox's own address, from the connector row (2026-12-09):
   * step 1 says which Google account actually consented, so a wrong-account
   * connect is visible the moment the step renders.
   */
  connectedAccount?: string | null;
  supportAddress: string;
  pastMailChoice: PastMailChoice | null;
  pigeonholes: {
    id: string;
    name: string;
    nameKey: string;
    description: string;
    autonomy: AutonomyLevel;
  }[];
  /**
   * The step-2 read (W-8). The server no longer runs it in the render (the
   * /onboarding 504, T7, 2026-12-08): step 2 asks for it on demand through
   * runSetupReadAction and shows its progress while it runs.
   */
  read?: SortRead | null;
  readError?: string;
}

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

const LEASH_LEVELS: { value: AutonomyLevel; label: string }[] = [
  { value: 'draft_only', label: 'Draft only' },
  { value: 'ask_first', label: 'Ask first' },
  { value: 'send', label: 'Send' },
];

const CONNECTORS: {
  name: string;
  description: string;
  state: 'connectable' | 'coming-soon' | 'gmail';
}[] = [
  { name: 'Stripe', description: 'Charges and plans, for billing answers.', state: 'connectable' },
  { name: 'Notion', description: 'Your help pages and internal notes.', state: 'connectable' },
  { name: 'Sentry', description: 'Errors, matched to bug reports.', state: 'coming-soon' },
  { name: 'Linear', description: 'Turn a flock into an issue.', state: 'coming-soon' },
  { name: 'GitHub', description: 'Know the moment a fix ships.', state: 'connectable' },
];

/** nameKey ('kind_words') maps to the Marker component's kind ('kind-words'). */
function markerKind(nameKey: string) {
  return nameKey.replace(/_/g, '-') as Parameters<typeof Marker>[0]['kind'];
}

export function SetupWizard(props: SetupWizardProps) {
  const [address, setAddress] = useState(props.supportAddress);
  const [addressError, setAddressError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [pastChoice, setPastChoice] = useState<PastMailChoice>(
    props.pastMailChoice ?? 'from_now_on',
  );
  // Step 4's clicked levels, held locally so the row shows the click at once
  // (the Segmented control is uncontrolled) and the values survive the server
  // props lagging behind a queued save.
  const [leashLevels, setLeashLevels] = useState<Record<string, AutonomyLevel>>({});
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingDepth = useRef(0);

  async function run(action: () => Promise<ActionResult>) {
    // Actions queue instead of being dropped: the old `if (pending) return;`
    // guard silently discarded every click while one was in flight, so the
    // leash step's rapid toggles never reached the database while the
    // Segmented control (uncontrolled) showed them as chosen — and the
    // release screen then contradicted what the person had picked. A queue
    // preserves the click order and releases `pending` only when drained.
    setPending(true);
    pendingDepth.current += 1;
    queueRef.current = queueRef.current
      .then(async () => {
        const result = await action();
        if (!result.ok) {
          setAddressError(result.error);
          return;
        }
        if ('url' in result && result.url) {
          // Both consent flavors navigate whole-page: emulated mode to the local
          // callback, real mode to Google. The callback lands back here.
          window.location.href = result.url;
        }
      })
      .catch((error: unknown) => {
        // A thrown action (network drop, bug) must not kill the queue or
        // vanish: surface it the same way a refused result is.
        setAddressError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        pendingDepth.current -= 1;
        if (pendingDepth.current === 0) setPending(false);
      });
    await queueRef.current;
  }

  const goTo = (step: number) => run(() => goToStepAction(step));
  const setAutonomyFor = (holeId: string, level: AutonomyLevel) => {
    setLeashLevels((current) => ({ ...current, [holeId]: level }));
    run(() => setAutonomyAction(holeId, level));
  };

  const rail = (
    <aside className="ob-onboard-side">
      <div className="pg-rail">
        <div className="pg-rail-art">
          <div className="ob-onboard-brand">
            <svg
              aria-hidden="true"
              viewBox="0 0 40 40"
              width="28"
              height="28"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="18" cy="20" r="14" fill="var(--ground)" />
              <path d="M30 16 L39 20 L30 24 Z" fill="var(--ground)" />
              <circle cx="21" cy="17" r="4.5" fill="var(--orange)" />
              <circle cx="21" cy="17" r="2" fill="var(--ink)" />
            </svg>
            <span className="pg-wordmark">pigeon</span>
          </div>
          {/* Ami, the Pigeon mascot — the perched pigeon with the violet wing,
              copied from the prototype's rail (first-run.html .pg-rail-art). */}
          <svg
            role="img"
            aria-label="Ami, the Pigeon mascot"
            viewBox="0 0 240 200"
            width="200"
            height="167"
          >
            <path d="M38 118 L4 136 L12 150 L54 140 Z" fill="#3A3F4B" />
            <path
              d="M40 120 C40 84 78 66 118 70 C150 73 176 92 176 120 C176 150 146 166 108 166 C70 166 40 150 40 120 Z"
              fill="#9AA3B2"
            />
            <path d="M56 114 C74 92 112 88 142 100 C134 130 104 148 60 140 Z" fill="#C9CFD9" />
            <path
              d="M82 140 L100 106"
              stroke="#3A3F4B"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M104 136 L120 104"
              stroke="#3A3F4B"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M138 86 C144 62 154 46 172 40 C192 44 198 68 190 90 C178 106 156 106 138 86 Z"
              fill="#5B3FD9"
            />
            <path d="M146 92 C158 100 176 99 188 88 C186 102 170 112 154 106 Z" fill="#0B7A66" />
            <circle cx="178" cy="44" r="24" fill="#7C8696" />
            <path d="M199 39 L224 48 L199 55 Z" fill="#2B2F38" />
            <circle cx="200" cy="42" r="5" fill="#F2F3EF" />
            <circle cx="184" cy="40" r="7" fill="#F28C28" />
            <circle cx="184" cy="40" r="3.2" fill="#15171C" />
            <path
              d="M100 164 L100 188 M100 188 L88 194 M100 188 L112 194 M126 162 L126 188 M126 188 L114 194 M126 188 L138 194"
              stroke="#E0566F"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <rect
              x="120"
              y="170"
              width="12"
              height="10"
              rx="2"
              fill="#F2F3EF"
              stroke="#15171C"
              strokeWidth="1.5"
            />
          </svg>
        </div>
        <ol>
          {SETUP_STEPS.map((label, index) => {
            const n = index + 1;
            const reached = props.finished || n <= props.step;
            const state = n === props.step && !props.finished ? 'step' : 'next';
            return (
              <li
                key={label}
                aria-current={state === 'step' ? 'step' : undefined}
                data-state={reached && n < props.step ? 'done' : state}
              >
                {reached && n < props.step ? (
                  <button type="button" onClick={() => goTo(n)}>
                    <i>{n}</i>
                    <span>{label}</span>
                  </button>
                ) : (
                  <>
                    <i>{n}</i>
                    <span>{label}</span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <div className="pg-rail-foot">
          <p className="ob-onboard-note">
            Takes about four minutes. Ami won&rsquo;t send a single reply until you say so.
          </p>
          <Button
            tone="quiet"
            size="lg"
            className="ob-sign-out"
            onClick={signOut}
            aria-label="Sign out"
          >
            Sign out
          </Button>
        </div>
      </div>
    </aside>
  );

  if (
    isDoneScreen({
      finished: props.finished,
      replay: props.replay,
      released: props.released,
      // A consent refusal must never be swallowed by the release screen
      // (the wrong-account refusal, 2026-12-09): when one rides the URL,
      // the wizard renders step 1 and says it instead.
      consentError: props.consentError,
    })
  ) {
    return (
      <div className="ob-wizard">
        {rail}
        <main className="ob-onboard-step">
          <div className="ob-onboard-content">
            <p className="pg-t-page ob-step-heading" tabIndex={-1}>
              All set
            </p>
            <p className="pg-t-lead ob-onboard-lead">
              Ami is in the air. New messages are sorted as they land, and drafts wait for you.
            </p>
            <ul className="ob-done-list">
              {props.read ? (
                <li>
                  {props.read.sorted} messages sorted into {props.read.tallies.length} pigeonholes
                </li>
              ) : (
                <li>{props.pigeonholes.length} pigeonholes ready for your mail</li>
              )}
              <li>
                {props.connected
                  ? '1 connector live, more whenever you want them'
                  : 'Connect your inbox whenever you like'}
              </li>
              <li>{leashSentence(props.pigeonholes.map((hole) => hole.autonomy))}</li>
            </ul>
            <div className="ob-done-actions">
              <Button size="lg" onClick={() => (window.location.href = '/inbox/all')}>
                Open the inbox
              </Button>
              <Button
                tone="secondary"
                size="lg"
                onClick={() => (window.location.href = '/onboarding?replay=1')}
              >
                Start over
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="ob-wizard">
      {rail}
      <main className="ob-onboard-step">
        <div className="ob-onboard-content">
          {props.step === 1 && (
            <StepInbox
              address={address}
              setAddress={setAddress}
              addressError={addressError}
              connected={props.connected}
              connectedNotice={props.connectedNotice}
              consentError={props.consentError}
              connectedAccount={props.connectedAccount}
              pastChoice={pastChoice}
              setPastChoice={setPastChoice}
              pending={pending}
              onConnect={() => run(() => startConsentAction(address))}
              onContinue={() => run(() => savePastMailChoiceAction(pastChoice))}
              onSkip={() => run(() => goToStepAction(2))}
            />
          )}
          {props.step === 2 && (
            <StepPigeonholes
              holes={props.pigeonholes}
              read={props.read ?? null}
              readError={props.readError}
              connected={props.connected}
              pending={pending}
              onBack={() => run(() => goToStepAction(1))}
              onContinue={() => run(() => goToStepAction(3))}
            />
          )}
          {props.step === 3 && (
            <StepConnectors
              connected={props.connected}
              pending={pending}
              onBack={() => run(() => goToStepAction(2))}
              onSkip={() => run(() => goToStepAction(4))}
            />
          )}
          {props.step === 4 && (
            <StepLeash
              holes={props.pigeonholes.map((hole) => ({
                ...hole,
                autonomy: leashLevels[hole.id] ?? hole.autonomy,
              }))}
              pending={pending}
              onBack={() => run(() => goToStepAction(3))}
              onRelease={() => run(releaseAction)}
              onSetAutonomy={(holeId, level) => setAutonomyFor(holeId, level)}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function signOut(): void {
  // Deliberately not awaited in render; the action only destroys the session
  // (see sign-out-action.ts) — once it resolves this client navigates whole-page
  // to /sign-in, so the back button cannot resurrect the inbox from cached
  // client state. Same contract as ShellFrame's signOutAndLeave.
  void signOutAction().then(() => {
    window.location.assign('/sign-in');
  });
}
function StepEyebrow({ n }: { n: number }) {
  return <p className="pg-t-eyebrow ob-step-eyebrow">Step {n} of 4</p>;
}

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

function StepInbox(props: StepInboxProps) {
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
            <ul className="ob-samples-list ob-history-preview">
              <li className="ob-sample">
                <span className="ob-sample-words">
                  <b>Desmond Ijeoma</b>
                  <span>Invoice export shows the wrong total</span>
                </span>
                <small className="pg-t-meta">Nov 12, 10:32 AM</small>
              </li>
              <li className="ob-sample">
                <span className="ob-sample-words">
                  <b>Nell Abara</b>
                  <span>I was charged twice this month</span>
                </span>
                <small className="pg-t-meta">Nov 12, 10:31 AM</small>
              </li>
            </ul>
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

interface StepPigeonholesProps {
  holes: SetupWizardProps['pigeonholes'];
  read: SortRead | null;
  readError?: string;
  connected: boolean;
  pending: boolean;
  onBack: () => void;
  onContinue: () => void;
}

function StepPigeonholes(props: StepPigeonholesProps) {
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
    runSetupReadAction()
      .then((result) => {
        if (cancelled) return;
        if (result.read) setRead(result.read);
        else {
          setReadError(result.error);
          setNotConnected(result.notConnected === true);
        }
      })
      .catch(() => {
        if (!cancelled) setReadError('The read could not run. Reload this step to try again.');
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
  return (
    <>
      <StepEyebrow n={2} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        {shownRead
          ? `Ami read your last ${shownRead.sorted} messages.`
          : 'Ami sorts your mail into pigeonholes.'}
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        Here&rsquo;s how they sort. Rename, merge, or add pigeonholes whenever you like.
      </p>
      {shownRead ? null : props.connected && !readError ? (
        <p className="pg-t-meta" role="status">
          {reading
            ? 'Ami is reading your last messages — this can take half a minute.'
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
      <div className="ob-scan-holes">
        {props.holes.map((hole) => (
          <div className="ob-scan-hole" key={hole.id}>
            <Marker kind={markerKind(hole.nameKey)} />
            <b>{hole.name}</b>
            <span className="pg-t-meta">{hole.description}</span>
          </div>
        ))}
      </div>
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

interface StepConnectorsProps {
  connected: boolean;
  pending: boolean;
  onBack: () => void;
  onSkip: () => void;
}

function StepConnectors(props: StepConnectorsProps) {
  const connectedCount = props.connected ? 1 : 0;
  return (
    <>
      <StepEyebrow n={3} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        Give Ami something to go on.
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        The more Ami can check, the fewer questions come back to you. Skip any of these and add them
        later.
      </p>
      <div className="ob-connectors">
        <div className="ob-connector-row">
          <div className="ob-connector-copy">
            <b>Gmail</b>
            <span className="pg-t-meta">Your support inbox, from step 1.</span>
          </div>
          {props.connected && <span className="ob-connector-state">Connected</span>}
        </div>
        {CONNECTORS.map((connector) => (
          <div className="ob-connector-row" key={connector.name}>
            <div className="ob-connector-copy">
              <b>{connector.name}</b>
              <span className="pg-t-meta">{connector.description}</span>
            </div>
            {connector.state === 'coming-soon' ? (
              <span className="pg-t-meta">Coming soon</span>
            ) : (
              <Button tone="secondary" disabled aria-label={`${connector.name} opens after setup`}>
                Connect
              </Button>
            )}
          </div>
        ))}
      </div>
      <p className="pg-t-meta ob-address-note">
        {connectedCount} of 3 connected. Slack and the chat widget live under Connectors too.
      </p>
      <div className="ob-step-actions">
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onBack}>
          Back
        </Button>
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onSkip}>
          Skip for now
        </Button>
      </div>
    </>
  );
}

interface StepLeashProps {
  holes: SetupWizardProps['pigeonholes'];
  pending: boolean;
  onBack: () => void;
  onRelease: () => void;
  onSetAutonomy: (holeId: string, level: AutonomyLevel) => void;
}

function StepLeash(props: StepLeashProps) {
  return (
    <>
      <StepEyebrow n={4} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        How long a leash?
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        Pick a starting point for every pigeonhole. You can loosen or tighten each one later.
      </p>
      <div className="ob-leash">
        {props.holes.map((hole) => (
          <div className="ob-leash-row" key={hole.id}>
            <div className="ob-leash-copy">
              <b>{hole.name}</b>
              <span className="pg-t-meta">Starting autonomy</span>
            </div>
            <Segmented
              label={`Autonomy for ${hole.name}`}
              options={LEASH_LEVELS.map((level) => level.label)}
              selected={LEASH_LEVELS.findIndex((level) => level.value === hole.autonomy)}
              onSelect={(index) => {
                const level = LEASH_LEVELS[index];
                if (level) props.onSetAutonomy(hole.id, level.value);
              }}
            />
          </div>
        ))}
      </div>
      <div className="ob-step-actions">
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onBack}>
          Back
        </Button>
        <Button size="lg" disabled={props.pending} onClick={props.onRelease}>
          Release Ami
        </Button>
      </div>
    </>
  );
}
