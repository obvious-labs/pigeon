import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { StepLeash } from './step-leash';
import type { AutonomyLevel } from '@/core/setup/service';

/**
 * CK-2 (2026-12-09): a replayed step 4 must not be a silent rewrite. The
 * screen shows the levels the pigeonholes carry today and says, before the
 * click, what Release Ami will set. First-run renders neither — its screen
 * is unchanged. The same static-render pattern as step-inbox-preview.test.tsx.
 */

const CURRENT: { name: string; autonomy: AutonomyLevel }[] = [
  { name: 'Bug', autonomy: 'ask_first' },
  { name: 'Kind words', autonomy: 'ask_first' },
  { name: 'Urgent', autonomy: 'draft_only' },
];

function render(props: Partial<Parameters<typeof StepLeash>[0]> = {}): string {
  return renderToStaticMarkup(
    <StepLeash
      chosen="draft_only"
      pending={false}
      onBack={() => {}}
      onRelease={() => {}}
      onChoose={() => {}}
      {...props}
    />,
  );
}

describe('StepLeash on a replay (CK-2: the release must never quietly rewrite levels)', () => {
  it('shows the current per-pigeonhole levels before the click', () => {
    const markup = render({ replay: true, currentLevels: CURRENT });
    expect(markup).toContain('Where your pigeonholes sit today');
    expect(markup).toContain('Kind words');
    expect(markup).toContain('Ask first');
  });

  it('says plainly, before the click, what the release will set', () => {
    // The chosen level rides the sentence: the default choice (Draft only)
    // is already warned about the moment the step renders, before any click.
    const markup = render({ replay: true, currentLevels: CURRENT });
    expect(markup).toContain('This sets every pigeonhole to “Draft only”');
    // The keep half, in the same sentence: tuned pigeonholes keep their level.
    expect(markup).toContain('pigeonholes you tuned in Pigeonholes settings keep their level');
  });

  it('warns about the level actually chosen, not a fixed one', () => {
    const markup = render({ chosen: 'send', replay: true, currentLevels: CURRENT });
    expect(markup).toContain('This sets every pigeonhole to “Send”');
  });

  it('first-run renders neither the current levels nor the warning', () => {
    // No replay props at all — the first-run screen is unchanged (the brief's
    // "keep the first-run behavior unchanged").
    const markup = render();
    expect(markup).not.toContain('Where your pigeonholes sit today');
    expect(markup).not.toContain('This sets every pigeonhole to');
  });
});
