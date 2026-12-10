/**
 * CK-11's find-results regression: every result is a link with an
 * accessible name — a screen reader must hear the subject and its hole
 * (or "Pigeonhole"), never a bare "link". The names ride the anchors as
 * aria-labels carrying exactly the visible words, so this test pins the
 * rendered result panel in happy-dom with the fetch response stubbed.
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

import { FindController } from './FindController';

const FIND_RESPONSE = {
  conversations: [
    { href: '/inbox/billing/cnv-1', subject: 'I was charged twice', name: 'Billing' },
  ],
  pigeonholes: [{ href: '/inbox/refunds', name: 'Refunds' }],
};

describe('FindController result links (CK-11)', () => {
  let root: Root;
  let container: HTMLElement;

  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
  });

  async function searchWith(response: unknown): Promise<void> {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(response) })),
    );
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root.render(<FindController variant="panel" />);
    });
    const input = document.querySelector('input');
    if (!input) {
      throw new Error('the find field is missing');
    }
    act(() => {
      // React's value tracker ignores a plain assignment, so the native
      // setter writes the value before the event fires.
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'charg');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // The controller debounces 200ms before fetching.
    await new Promise((resolve) => setTimeout(resolve, 250));
    await act(async () => {
      await Promise.resolve();
    });
  }

  it('names every result link with its visible words', async () => {
    await searchWith(FIND_RESPONSE);
    const links = Array.from(document.querySelectorAll('a.pg-find-result'));
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Refunds, Pigeonhole',
      'I was charged twice, Billing',
    ]);
  });
});
