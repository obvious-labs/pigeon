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

  it("carries the build owner's exact words on the replayed warning (CK-2 retest)", () => {
    // Her words, Dec 9 2026: no em dash, and no "every pigeonhole" half
    // contradicting the keep half — the release moves only the holes still
    // on their starting level. The move half names the chosen level (Dec 10
    // audit, the #213 regression); the pinned form is the parameterized
    // sentence, tested for every level below.
    const markup = render({ replay: true, currentLevels: CURRENT });
    expect(markup).toContain('Pigeonholes still on their starting level move to Draft only.');
    expect(markup).toContain('Ones you changed keep their level.');
  });

  it('names the chosen level in the warning, for every level (Dec 10 audit)', () => {
    // The #213 regression hard-coded "Draft only" no matter what was
    // picked. The warning must name the level the owner actually chose:
    // Draft only, Ask first AND Send.
    for (const [chosen, label] of [
      ['draft_only', 'Draft only'],
      ['ask_first', 'Ask first'],
      ['send', 'Send'],
    ] as [AutonomyLevel, string][]) {
      const markup = render({ chosen, replay: true, currentLevels: CURRENT });
      expect(markup).toContain(`Pigeonholes still on their starting level move to ${label}.`);
      expect(markup).toContain('Ones you changed keep their level.');
    }
  });

  it('renders the warning card with no em dash anywhere (Q-5)', () => {
    const markup = render({ replay: true, currentLevels: CURRENT });
    expect(markup).not.toContain('—');
  });

  it('keeps the keep-their-level half fixed whatever level is chosen', () => {
    // The keep half never varies; the move half names the chosen level.
    const markup = render({ chosen: 'send', replay: true, currentLevels: CURRENT });
    expect(markup).toContain('Pigeonholes still on their starting level move to Send.');
    expect(markup).toContain('Ones you changed keep their level.');
  });

  it('first-run renders neither the current levels nor the warning', () => {
    // No replay props at all — the first-run screen is unchanged (the brief's
    // "keep the first-run behavior unchanged").
    const markup = render();
    expect(markup).not.toContain('Where your pigeonholes sit today');
    expect(markup).not.toContain('Pigeonholes still on their starting level');
  });
});
