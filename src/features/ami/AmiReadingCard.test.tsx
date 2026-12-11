/**
 * The What Ami reads card (issue #333): the two pills are always offered
 * with the workspace's current choice pressed, and the guide line under
 * them is the mode's own words. Rendered with react-dom/server, no DOM —
 * the autonomy card suite's pattern.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  useRouterFinish: undefined,
}));

import { AmiReadingCard } from './AmiReadingCard';

const noopAction = async () => ({ ok: true as const, data: null });

describe('the What Ami reads card (issue #333)', () => {
  it('the redact choice is pressed and its guide names what is replaced', () => {
    const markup = renderToStaticMarkup(
      <AmiReadingCard reading="redact" setReading={noopAction} />,
    );
    expect(markup).toContain('What Ami reads');
    expect(markup).toContain('Redact sensitive details');
    expect(markup).toContain('Send messages as written');
    // The pressed pill is the redact one: it renders first in the pills'
    // fixed order, before the full choice's label.
    expect(markup.indexOf('aria-pressed="true"')).toBeLessThan(
      markup.indexOf('Send messages as written'),
    );
    expect(markup).toContain('replaced with placeholders');
  });

  it("the 'full' choice is pressed and its guide says nothing is redacted", () => {
    const markup = renderToStaticMarkup(<AmiReadingCard reading="full" setReading={noopAction} />);
    // Exactly one pressed pill, and it is the full choice: the pressed
    // marker falls after the redact pill's label.
    expect(markup.split('aria-pressed="true"')).toHaveLength(2);
    expect(markup.indexOf('aria-pressed="true"')).toBeGreaterThan(
      markup.indexOf('Redact sensitive details'),
    );
    expect(markup).toContain('exactly as a customer wrote them');
    expect(markup).not.toContain('replaced with placeholders');
  });
});
