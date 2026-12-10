/**
 * CK-9's regression: the sidebar renders the priority markers on the ink
 * surface, so its aside must carry pg-on-ink — the pattern's on-ink rule
 * (`.pg-on-ink .pg-marker`) is what swaps each marker to its on-ink
 * variant, Urgent's included. Without the class the marker keeps its
 * base ink color and disappears against the dark rail.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { Sidebar } from './Sidebar';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

describe('the sidebar on-ink markers (CK-9)', () => {
  it('renders the aside with the pg-on-ink surface class', () => {
    const html = renderToStaticMarkup(
      <Sidebar activeView="inbox" onSignOut={async () => undefined} />,
    );
    expect(html).toContain('class="shell-side pg-on-ink"');
  });
});
