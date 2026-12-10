/**
 * The root 404's session switch, prerendered like the site page tests
 * (async components and the footer's connection() cannot run under a sync
 * render): a signed-in visitor must land inside the app's frame with the
 * same NotFound screen the site draws (S-4), never a different 404; a
 * signed-out visitor keeps the site's frame (P-9). The (app) layout and the
 * session reader are doubled, since the boundary's structure and words are
 * what can drift, not the shell's data.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { metadata } from './not-found';

// connection() throws outside a request scope, and the session module drags
// in better-auth at import time; neither is this test's subject. The mocked
// getDb makes the footer's health check fail into its honest fallback.
vi.mock('next/server', () => ({ connection: async () => {} }));
const mocks = vi.hoisted(() => ({ readAuthSession: vi.fn() }));
vi.mock('@/auth/session', () => mocks);
vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('./(app)/layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-frame">{children}</div>
  ),
}));

describe('the root 404 metadata', () => {
  it('composes the "·" separator like every other page (retest 4)', () => {
    expect(metadata.title).toEqual({ absolute: 'Page not found · Pigeon' });
  });
});

async function renderNotFound(): Promise<string> {
  const { default: NotFoundRoute } = await import('./not-found');
  const { prelude } = await prerender(createElement(NotFoundRoute, {}));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

describe('root not-found', () => {
  beforeEach(() => {
    mocks.readAuthSession.mockReset();
  });

  it('renders the shared NotFound inside the app frame for a signed-in visitor', async () => {
    mocks.readAuthSession.mockResolvedValue({
      user: { id: 'u1', email: 'wren@birdseed.example' },
    });
    const html = await renderNotFound();
    expect(html).toContain('data-testid="app-frame"');
    expect(html).toContain('This page flew off');
    expect(html).toContain('Go to the home page');
  });

  it('renders the same NotFound on the site frame for a signed-out visitor', async () => {
    mocks.readAuthSession.mockResolvedValue(null);
    const html = await renderNotFound();
    expect(html).toContain('This page flew off');
    expect(html).not.toContain('data-testid="app-frame"');
  });
});
