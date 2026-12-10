/**
 * #355's regression: the Find sheet remembers the last executed query for
 * the session. PhoneFrame renders the sheet only while it is open, so the
 * controller unmounts on every close — the field's useState forgets the
 * query unless it is kept in sessionStorage and reseeded on the next mount.
 * Rendered in happy-dom with the fetch response stubbed, like the
 * find-result-names harness.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

// React 19 only treats act() as a test environment when this flag is set;
// without it every act call warns (the render still works).
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

import { FindController } from './FindController';

const FIND_RESPONSE = {
  conversations: [{ href: '/inbox/billing/cnv-1', subject: 'I was charged twice', name: 'Billing' }],
  pigeonholes: [],
};

describe('FindController remembers the last executed query (#355)', () => {
  let root: Root;
  let container: HTMLElement;

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
  });

  /** Type into the field the way a person does, through an input event. */
  function type(text: string): void {
    const input = document.querySelector('input');
    if (!input) {
      throw new Error('the find field is missing');
    }
    act(() => {
      // React's value tracker ignores a plain assignment, so the native
      // setter writes the value before the event fires.
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  /** Render the sheet fresh — the stand-in for reopening the Find sheet. */
  function openSheet(): HTMLInputElement {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(FIND_RESPONSE) })),
    );
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root.render(<FindController variant="sheet" />);
    });
    const input = document.querySelector('input');
    if (!input) {
      throw new Error('the find field is missing');
    }
    return input as HTMLInputElement;
  }

  /** Flush the controller's 200ms debounce and settle the fetch. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    await act(async () => {
      await Promise.resolve();
    });
  }

  it('restores the last executed query when the sheet reopens', async () => {
    openSheet();
    type('charg');
    await settle();
    act(() => root.unmount());

    const reopened = openSheet();
    expect(reopened.value).toBe('charg');
  });

  it('shows an empty field after the field was cleared and the sheet reopens', async () => {
    openSheet();
    type('charg');
    await settle();

    // Emptying the field (backspace, the ✕) fires only an input event —
    // no onSearch — so the controller must forget the query right there.
    type('');
    await settle();
    act(() => root.unmount());

    const reopened = openSheet();
    expect(reopened.value).toBe('');
  });

  it('forgets the query on Escape (an explicit onSearch with an empty value)', async () => {
    openSheet();
    type('charg');
    await settle();

    const input = document.querySelector('input');
    if (!input) {
      throw new Error('the find field is missing');
    }
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(sessionStorage.getItem('pg-find-last-query')).toBe(null);
    expect(input.value).toBe('');
  });

  it('does not run a search for a restored query until the person types', async () => {
    sessionStorage.setItem('pg-find-last-query', 'charg');
    openSheet();

    await new Promise((resolve) => setTimeout(resolve, 250));
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('starts empty on the panel variant, which never unmounts', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(FIND_RESPONSE) })),
    );
    sessionStorage.setItem('pg-find-last-query', 'charg');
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
    // The panel is server-rendered; a seeded defaultValue there would
    // disagree with the server HTML on hydration.
    expect(input.value).toBe('');
  });
});
