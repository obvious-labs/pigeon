/**
 * The Airforce pricing card's CTA (W-64, drift rank 5): the prototype's
 * words are "Send us a message" — the card's price line reads "Let's talk",
 * and the built CTA had borrowed the price's words. Pins the copy and the
 * mailto destination on the home page's static markup.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// connection() throws outside a request scope; the home page only reads
// the session cookie's presence, and the session module drags in
// better-auth at import time — neither is Next's business nor these
// tests'.
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/auth/session', () => ({ hasSessionHeaders: async () => false }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

async function renderHomePage(): Promise<string> {
  const { default: HomePage } = await import('./page');
  const { prelude } = await prerender(createElement(HomePage, {}));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

describe('the home page pricing cards (W-64)', () => {
  let html: string;

  beforeEach(async () => {
    html = await renderHomePage();
  });

  it('asks Airforce visitors to send a message, not to talk', () => {
    expect(html).toContain('Send us a message');
    expect(html).not.toContain("Let's talk</a>");
  });

  it('keeps "Let\'s talk" on the Airforce price line and the mailto on the CTA', () => {
    const card = html.slice(html.indexOf('Airforce'), html.indexOf('Airforce') + 2500);
    expect(card).toContain('Let&#x27;s talk');
    expect(card).toMatch(/mailto:hello@trypigeon\.app\?subject=Airforce[^>]*>\s*Send us a message/);
  });
});
