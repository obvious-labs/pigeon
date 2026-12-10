import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import { isDoneScreen, leashSentence, replayEntryStep } from './wizard-view';
import type { AutonomyLevel } from '@/core/setup/service';

describe('isDoneScreen (W-9, Q-8: Replay must reach the release screen)', () => {
  it('a first-run workspace shows the release screen as soon as setup is finished', () => {
    expect(isDoneScreen({ finished: true, replay: false, released: false })).toBe(true);
  });

  it('a replay keeps the wizard steps even on a finished workspace', () => {
    expect(isDoneScreen({ finished: true, replay: true, released: false })).toBe(false);
  });

  it('a replay that just released shows the release screen (?released=1)', () => {
    expect(isDoneScreen({ finished: true, replay: true, released: true })).toBe(true);
  });

  it('an unfinished workspace never shows the release screen', () => {
    expect(isDoneScreen({ finished: false, replay: false, released: false })).toBe(false);
    expect(isDoneScreen({ finished: false, replay: true, released: true })).toBe(false);
  });

  it('a consent refusal (?error=) never shows the release screen — even when finished', () => {
    // The wrong-account refusal (2026-12-09): the callback redirected to
    // /onboarding?error=…, but a finished workspace fast-forwarded to the
    // "All set" screen and the sentence naming both addresses vanished. A
    // refusal must always be readable, so it suppresses the done screen.
    expect(
      isDoneScreen({ finished: true, replay: false, released: false, consentError: 'refused' }),
    ).toBe(false);
    expect(
      isDoneScreen({ finished: true, replay: false, released: true, consentError: 'refused' }),
    ).toBe(false);
    expect(
      isDoneScreen({ finished: true, replay: true, released: true, consentError: 'refused' }),
    ).toBe(false);
    // No error → the old decision stands.
    expect(isDoneScreen({ finished: true, replay: false, released: false })).toBe(true);
  });

  it('the wizard renders on the shared decision and the release action navigates with the flag', () => {
    // Wiring guard: the render gate and the action must agree on the flag,
    // or the Replay release screen never appears (the bug this guards: the
    // gate read only `finished && !replay`, so Release Ami looked dead).
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain('released: props.released,');
    expect(wizard).toContain('consentError: props.consentError,');
    const actions = readFileSync(new URL('./actions.ts', import.meta.url), 'utf8');
    expect(actions).toContain("url: '/onboarding?released=1'");
  });

  it('the page renders a consent error on step 1, whatever the persisted step says', () => {
    // Wiring guard for the second drop point (the same 2026-12-09 refusal):
    // the page must pin step 1 while an error rides the URL, and must keep
    // passing the sentence down — otherwise StepInbox, the only renderer of
    // consentError, never mounts on a workspace parked on step 2–4.
    const page = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8');
    expect(page).toContain('replayEntryStep({ replay, resumed, consentError, savedStep })');
    expect(page).toContain('consentError={consentError}');
  });
});

describe('the deliberate moves and the error pin coexist (the dead Skip, 2026-12-09)', () => {
  // The reported defect: on /onboarding?error=…, "Skip for now" ran — the
  // action persisted step 2 — but the revalidated re-render read the same
  // URL, whose ?error= re-pinned step 1 over the just-persisted step. The
  // click looked dead. Both advance actions now navigate whole-page to the
  // bare /onboarding so the stale error cannot outvote the move, while the
  // page's pin stays for an error that LANDS.
  it('goToStepAction navigates whole-page to the bare /onboarding', () => {
    const actions = readFileSync(new URL('./actions.ts', import.meta.url), 'utf8');
    const goTo = actions.slice(actions.indexOf('goToStepAction'));
    expect(goTo).toContain("actionOk(null, { url: '/onboarding' })");
  });

  it('savePastMailChoiceAction navigates whole-page to the bare /onboarding too', () => {
    // The sibling advance (step 1's Continue on a connected workspace) had
    // the same shape: persist step 2, return no URL, and the error URL
    // re-pins — fixed as the same class, not just the skip instance.
    const actions = readFileSync(new URL('./actions.ts', import.meta.url), 'utf8');
    const save = actions.slice(
      actions.indexOf('savePastMailChoiceAction'),
      actions.indexOf('releaseAction'),
    );
    expect(save).toContain("actionOk(null, { url: '/onboarding' })");
  });

  it('the page keeps the error pin, so a landing refusal still holds step 1', () => {
    // The coexistence half: the clean-URL navigation must not come at the
    // price of the pin — a consent error arriving on the URL still pins
    // step 1 and StepInbox still renders the sentence.
    const page = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8');
    expect(page).toContain('replayEntryStep({ replay, resumed, consentError, savedStep })');
    expect(page).toContain('consentError={consentError}');
  });
});

describe('replayEntryStep (CK-2, 2026-12-09: a replay starts at step 1)', () => {
  it("a replay entry renders step 1, never the first run's saved step", () => {
    // The reported defect: the menu's ?replay=1 resumed the persisted step 4
    // on a finished workspace — one click from silently rewriting every
    // pigeonhole's level. The entry always starts at step 1.
    expect(replayEntryStep({ replay: true, resumed: false, savedStep: 4 })).toBe(1);
    expect(replayEntryStep({ replay: true, resumed: false, savedStep: 2 })).toBe(1);
  });

  it("a replay's moves after it lands render the step they saved", () => {
    // ?resumed=1 rides every move the replay makes after entry (the wizard
    // keeps the replay on the address); those moves render the persisted
    // step, exactly like a first run's — or the wizard would trap at step 1.
    expect(replayEntryStep({ replay: true, resumed: true, savedStep: 3 })).toBe(3);
  });

  it('a first run is unchanged: no replay, the saved step renders', () => {
    expect(replayEntryStep({ replay: false, resumed: false, savedStep: 4 })).toBe(4);
    expect(replayEntryStep({ replay: false, resumed: false, savedStep: 1 })).toBe(1);
  });

  it('a consent refusal still pins step 1, whatever the replay says', () => {
    expect(
      replayEntryStep({ replay: true, resumed: false, consentError: 'refused', savedStep: 4 }),
    ).toBe(1);
    expect(
      replayEntryStep({ replay: true, resumed: true, consentError: 'refused', savedStep: 2 }),
    ).toBe(1);
  });

  it('the wizard keeps the replay on the address across its moves', () => {
    // Wiring guard: a bare /onboarding after a replay move would drop a
    // finished workspace onto the "All set" screen mid-replay, and the entry
    // pin would re-fire on every move (trapping at step 1). The moves must
    // carry ?replay=1&resumed=1.
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain("'/onboarding?replay=1&resumed=1'");
  });

  it('the replayed setup screen offers Back to the inbox (CK-2)', () => {
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain('Back to the inbox');
    expect(wizard).toContain("window.location.assign('/inbox/all')");
  });

  it('the step rail marks the current step on a replayed, finished workspace', () => {
    // aria-current (CK-2): the old `!props.finished` guard left every rail
    // item unmarked exactly on the replay screen the finding came from. The
    // current-step decision must read the done screen, not `finished`.
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain("!done && n === props.step ? 'step' : 'next'");
    expect(wizard).toContain("aria-current={state === 'step' ? 'step' : undefined}");
  });
});

describe('leashSentence (W-9, Q-5: the release copy tells the truth about the choices)', () => {
  it("a uniform Draft only selection keeps the prototype's sentence", () => {
    const levels = ['draft_only', 'draft_only', 'draft_only'] as const;
    expect(leashSentence([...levels])).toBe('Every pigeonhole starts on “Draft only”');
  });

  it('a uniform Ask first selection says Ask first, never Draft only', () => {
    const levels = ['ask_first', 'ask_first', 'ask_first', 'ask_first'] as const;
    expect(leashSentence([...levels])).toBe('Every pigeonhole starts on “Ask first”');
  });

  it('a mixed selection names the actual counts instead of claiming "Every"', () => {
    // The reported defect: seven holes set to Draft only, the first still on
    // Ask first, and the screen claimed "Every pigeonhole starts on 'Ask
    // first'" — reading only pigeonholes[0]. The sentence must reflect all.
    const levels: AutonomyLevel[] = ['ask_first'];
    for (let i = 0; i < 7; i += 1) levels.push('draft_only');
    expect(leashSentence(levels)).toBe(
      'Pigeonholes start where you set them: 7 on “Draft only” and 1 on “Ask first”',
    );
  });

  it('a three-way mix lists every level', () => {
    const levels = ['send', 'ask_first', 'draft_only'] as const;
    expect(leashSentence([...levels])).toBe(
      'Pigeonholes start where you set them: 1 on “Draft only”, 1 on “Ask first” and 1 on “Send”',
    );
  });

  it("an empty list falls back to the prototype's default", () => {
    expect(leashSentence([])).toBe('Every pigeonhole starts on “Draft only”');
  });

  it('the wizard renders the sentence from every hole, not just the first', () => {
    // Wiring guard: the done screen must read all pigeonholes' levels (the
    // bug this guards: it read pigeonholes[0] only, so a mixed selection
    // was announced by whichever hole sorted first).
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain('leashSentence(props.pigeonholes.map((hole) => hole.autonomy))');
  });
});
