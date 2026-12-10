/**
 * The pigeonholes table's autonomy chips (A-11, build-owner retest of
 * #184, Dec 10; identity fix Dec 10, #247 production finding): a reserved
 * hole's row shows the chip word the server's own refusal uses — Shooed's
 * 'No reply', Needs a human's 'Never Ami' — derived from the hole's slug,
 * never from the stored level, which a pre-guard workspace may have left
 * at Draft only. Statically pinned here (the suite renders with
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

function holeWith(
  name: string,
  autonomyValue: string,
  nameKey = 'needs-a-human',
): PigeonholeRowView {
  return {
    id: `hole-${name}`,
    name,
    description: 'Contracts, legal questions, or anyone upset twice.',
    marker: 'bug',
    goesTo: 'Unassigned',
    // The display string deliberately disagrees with the raw value: the
    // row must speak from the identity, so a drifted display string can
    // never put 'Draft only' on a reserved hole.
    autonomy: 'Draft only',
    nameKey,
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
    const markup = tableWith([holeWith('Shooed', 'no_reply', 'shooed')]);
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
    const markup = tableWith([holeWith('Billing', 'draft_only', 'billing')]);
    expect(markup).toContain('Draft only');
  });

  it("a legacy stored 'draft_only' on a reserved hole still reads reserved (#247)", () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the stored-level read drew
    // 'Draft only'. The slug — not the level — decides the chip.
    const markup = tableWith([holeWith('Needs a human', 'draft_only')]);
    expect(markup).toContain('Never Ami');
    expect(markup).not.toContain('Draft only');
  });

  it("a legacy stored level on Shooed's slug reads 'No reply' (#247)", () => {
    const markup = tableWith([holeWith('Shooed', 'draft_only', 'shooed')]);
    expect(markup).toContain('No reply');
    expect(markup).not.toContain('Draft only');
  });
});
