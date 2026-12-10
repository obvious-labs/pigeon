import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { StepPigeonholes } from './step-pigeonholes';
import type { SortRead } from '@/core/setup/service';
import { setupReadPartialWords } from '@/core/shared/error-words';

/**
 * Step 2's read states (woc_er6): a complete read says it read the last N
 * messages; a read the deadline stopped early says so with the honest
 * count and keeps the tallies. The same static-render pattern as the
 * step-1 preview's tests: renderToStaticMarkup and read the markup.
 */

function read(overrides: Partial<SortRead>): SortRead {
  return {
    sorted: 12,
    tallies: [{ pigeonholeId: 'hole-1', pigeonholeName: 'Bug', count: 12 }],
    ...overrides,
  };
}

const BASE = {
  read: null,
  readError: undefined,
  connected: true,
  pending: false,
  onBack: () => {},
  onContinue: () => {},
} satisfies StepPigeonholesProps;

function markup(props: Partial<StepPigeonholesProps>): string {
  return renderToStaticMarkup(<StepPigeonholes {...BASE} {...props} />);
}

describe('StepPigeonholes read states', () => {
  it('says it read the last N messages on a complete read', () => {
    const html = markup({ read: read({}) });
    expect(html).toContain('Ami read your last 12 messages.');
    expect(html).not.toContain('stopped early');
  });

  it('says the read stopped early with the honest count and keeps the tallies (woc_er6)', () => {
    const html = markup({
      read: read({ sorted: 7, stoppedEarly: true, mailboxTotal: 50 }),
    });
    expect(html).toContain(setupReadPartialWords(7, 50));
    expect(html).toContain('Ami sorted 7 of your messages.');
    // The tallies are still on the card.
    expect(html).toContain('Bug');
  });

  it('falls back to the sorted count as the total when no total is known', () => {
    const html = markup({
      read: read({ sorted: 7, stoppedEarly: true }),
    });
    expect(html).toContain(setupReadPartialWords(7, 7));
  });
});

// The props type is needed for the satisfies above; re-exported read-only.
type StepPigeonholesProps = Parameters<typeof StepPigeonholes>[0];
