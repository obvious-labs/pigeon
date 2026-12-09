import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import { isDoneScreen } from './wizard-view';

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
