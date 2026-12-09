import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import { isDoneScreen, leashSentence } from './wizard-view';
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

  it('the wizard renders on the shared decision and the release action navigates with the flag', () => {
    // Wiring guard: the render gate and the action must agree on the flag,
    // or the Replay release screen never appears (the bug this guards: the
    // gate read only `finished && !replay`, so Release Ami looked dead).
    const wizard = readFileSync(new URL('./setup-wizard.tsx', import.meta.url), 'utf8');
    expect(wizard).toContain(
      'isDoneScreen({ finished: props.finished, replay: props.replay, released: props.released })',
    );
    const actions = readFileSync(new URL('./actions.ts', import.meta.url), 'utf8');
    expect(actions).toContain("url: '/onboarding?released=1'");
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
