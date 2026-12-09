'use client';

import { useRef, useState } from 'react';

import { signOutAction } from '../(app)/sign-out-action';
import { Button } from '@design/components/Button';
import {
  goToStepAction,
  releaseAction,
  savePastMailChoiceAction,
  startConsentAction,
} from './actions';
import type { ActionResult } from '@/core/shared/action-result';
import type { AutonomyLevel, PastMailChoice, SortRead } from '@/core/setup/service';
import { SETUP_STEPS } from '@/core/setup/service';
import { isDoneScreen, leashSentence } from './wizard-view';
import { StepConnectors } from './step-connectors';
import { StepInbox } from './step-inbox';
import { StepLeash } from './step-leash';
import { StepPigeonholes } from './step-pigeonholes';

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
  /**
   * Set by ?resumed=1: a move a replay made after it landed (CK-2). The
   * menu's own ?replay=1 without it is the replay's ENTRY — the page resets
   * the view to step 1 there; the moves after it render the step they saved.
   */
  resumed: boolean;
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

export function SetupWizard(props: SetupWizardProps) {
  const [address, setAddress] = useState(props.supportAddress);
  const [addressError, setAddressError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [pastChoice, setPastChoice] = useState<PastMailChoice>(
    props.pastMailChoice ?? 'from_now_on',
  );
  // Step 4's chosen starting autonomy, held locally so the choice card shows
  // the click at once; releasing applies it to every pigeonhole (the
  // prototype's step 4 is one choice for the whole workspace, not one per
  // hole).
  const [leash, setLeash] = useState<AutonomyLevel>('draft_only');
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingDepth = useRef(0);

  async function run(action: () => Promise<ActionResult<null>>) {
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
          // CK-2 (2026-12-09): a replay's moves keep the replay on the
          // address — a bare /onboarding would drop a finished workspace onto
          // the "All set" screen mid-replay, and the entry pin (page.tsx,
          // replayEntryStep) must fire once, on the menu's own ?replay=1, not
          // on every move. ?resumed=1 says "this move already happened".
          // The consent URL is Google's or the callback's, never ours, so it
          // rides untouched.
          const target =
            props.replay && result.url === '/onboarding'
              ? '/onboarding?replay=1&resumed=1'
              : result.url;
          window.location.href = target;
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

  // The done-screen decision, hoisted so the rail reads it too: on the "All
  // set" screen no rail item is the current step; on a replayed wizard the
  // current step is marked even though the workspace is finished (CK-2: the
  // old !props.finished guard left every rail item unmarked exactly on the
  // screen the finding came from).
  const done = isDoneScreen({
    finished: props.finished,
    replay: props.replay,
    released: props.released,
    // A consent refusal must never be swallowed by the release screen
    // (the wrong-account refusal, 2026-12-09): when one rides the URL,
    // the wizard renders step 1 and says it instead.
    consentError: props.consentError,
  });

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
            const state = !done && n === props.step ? 'step' : 'next';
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
          {/* CK-2 (2026-12-09): a replayed setup needs a way back to the app
              — until now the screen offered only Sign out. First-run has no
              inbox to return to (the app redirects here while setup owes),
              so the link shows on a replay only. */}
          {props.replay && (
            <Button tone="secondary" size="lg" className="ob-back-to-inbox" onClick={backToInbox}>
              Back to the inbox
            </Button>
          )}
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

  const phoneFoot = (
    // The prototype's mobile-only Sign out foot (first-run.html:
    // .ob-onboard-phonefoot is display:none above 799px, where the rail's
    // own Sign out shows instead).
    <div className="ob-onboard-phonefoot">
      {props.replay && (
        <Button tone="secondary" size="lg" onClick={backToInbox}>
          Back to the inbox
        </Button>
      )}
      <Button tone="quiet" size="lg" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );

  if (done) {
    return (
      <div className="ob-wizard">
        {rail}
        <main className="ob-onboard-step">
          <div className="ob-onboard-content">
            <p className="pg-t-eyebrow ob-step-eyebrow">All set</p>
            <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
              Ami is in the air.
            </h1>
            <p className="pg-t-lead ob-onboard-lead">
              New messages are sorted as they land, and drafts wait for you.
            </p>
            <ul className="ob-finish-bullets">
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
            <div className="ob-step-actions">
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
        {phoneFoot}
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
              chosen={leash}
              pending={pending}
              // CK-2 (2026-12-09): a replayed step 4 shows the levels the
              // pigeonholes carry today and warns before the click — the
              // release must never quietly rewrite them again.
              replay={props.replay}
              currentLevels={props.pigeonholes.map((hole) => ({
                name: hole.name,
                autonomy: hole.autonomy,
              }))}
              onBack={() => run(() => goToStepAction(3))}
              onRelease={() => run(() => releaseAction(leash))}
              onChoose={(level) => setLeash(level)}
            />
          )}
        </div>
      </main>
      {phoneFoot}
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

function backToInbox(): void {
  // CK-2 (2026-12-09): the replayed setup screen's way back to the app.
  // Whole-page like every other exit here, so no wizard state survives it.
  window.location.assign('/inbox/all');
}

export function StepEyebrow({ n }: { n: number }) {
  return <p className="pg-t-eyebrow ob-step-eyebrow">Step {n} of 4</p>;
}
