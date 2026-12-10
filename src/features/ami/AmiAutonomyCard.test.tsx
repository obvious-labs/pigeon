/**
 * The autonomy card's reserved-hole contract (A-11, build-owner retest of
 * #184, Dec 10): a card row fed a reserved level used to fall through the
 * three-pill lookup — nothing pressed, yet Draft / Ask first / Send all
 * selectable — while the server refused any level on the hole with the
 * chip's own words (ReservedAutonomyError). Now the card shows what the
 * server enforces, statically pinned here (the suite renders with
 * react-dom/server, no DOM):
 *
 * - A 'never' row (Needs a human) shows the chip word 'Never Ami' and no
 *   selectable level.
 * - A 'no_reply' row (Shooed) shows the chip word 'No reply' and no
 *   selectable level.
 * - A normal level row still offers the three pills with its own pressed.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  useRouterFinish: undefined,
}));

import { AmiAutonomyCard } from './AmiAutonomyCard';

const noopAction = async () => ({ ok: true as const, data: null });

function cardWith(level: string) {
  return renderToStaticMarkup(
    <AmiAutonomyCard
      autonomy={[{ id: 'hole-1', name: 'Needs a human', level }]}
      setAutonomy={noopAction}
    />,
  );
}

describe('the autonomy card on a reserved hole (A-11 retest of #184)', () => {
  it("a 'never' row shows 'Never Ami' and offers no level", () => {
    const markup = cardWith('never');
    expect(markup).toContain('Needs a human');
    expect(markup).toContain('Never Ami');
    expect(markup).not.toContain('Draft');
    expect(markup).not.toContain('Ask first');
    expect(markup).not.toContain('Send');
  });

  it("a 'no_reply' row shows 'No reply' and offers no level", () => {
    const markup = cardWith('no_reply');
    expect(markup).toContain('No reply');
    expect(markup).not.toContain('Draft');
    expect(markup).not.toContain('Ask first');
    expect(markup).not.toContain('Send');
  });

  it('a normal level row still offers the three pills, its own pressed', () => {
    const markup = cardWith('ask_first');
    expect(markup).toContain('Draft');
    expect(markup).toContain('Ask first');
    expect(markup).toContain('Send');
    expect(markup).toContain('aria-pressed="true"');
  });
});
