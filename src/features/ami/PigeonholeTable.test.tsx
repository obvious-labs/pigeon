/**
 * The pigeonholes table's autonomy chips (A-11, build-owner retest of
 * #184, Dec 10): a reserved hole's row shows the chip word the server's
 * own refusal uses — Shooed's 'No reply', Needs a human's 'Never Ami' —
 * derived from the raw behavior value, never a display string that could
 * drift from it. Statically pinned here (the suite renders with
 * react-dom/server, no DOM).
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The table reads the router for the (CK-7) ?new=1 cleanup on close; the
// static render needs a stub, like the other component suites.
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
}));

import { PigeonholeTable } from './PigeonholeTable';
import type { PigeonholeRowView } from './PigeonholeSettingsScreen';

function holeWith(name: string, autonomyValue: string): PigeonholeRowView {
  return {
    id: `hole-${name}`,
    name,
    description: 'Contracts, legal questions, or anyone upset twice.',
    marker: 'bug',
    goesTo: 'Unassigned',
    // The display string deliberately disagrees with the raw value: the
    // row must speak from the raw value, so a drifted display string can
    // never put 'Draft only' on a reserved hole.
    autonomy: 'Draft only',
    goesToValue: null,
    autonomyValue,
  };
}

const noopAction = async () => ({ ok: true as const, data: null });

function tableWith(holes: PigeonholeRowView[]) {
  return renderToStaticMarkup(
    <PigeonholeTable
      openNew={false}
      holes={holes}
      members={[]}
      goesToOptions={[]}
      addPigeonhole={noopAction}
      editPigeonhole={noopAction}
    />,
  );
}

describe('the pigeonholes table on reserved holes (A-11 retest of #184)', () => {
  it("Shooed's row chip reads 'No reply'", () => {
    const markup = tableWith([holeWith('Shooed', 'no_reply')]);
    expect(markup).toContain('Shooed');
    expect(markup).toContain('No reply');
    expect(markup).not.toContain('Draft only');
  });

  it("Needs a human's row chip reads 'Never Ami'", () => {
    const markup = tableWith([holeWith('Needs a human', 'never')]);
    expect(markup).toContain('Never Ami');
    expect(markup).not.toContain('Draft only');
  });

  it("a level hole's row chip reads its own level", () => {
    const markup = tableWith([holeWith('Billing', 'draft_only')]);
    expect(markup).toContain('Draft only');
  });
});
