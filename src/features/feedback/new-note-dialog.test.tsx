/**
 * CK-7's New-note regression: Escape closes the dialog the way Cancel
 * does. The library Dialog fires onClose on the key (the Menu package's
 * fix); this call site had not wired the prop, so the press reached
 * nobody. The test opens the dialog and presses Escape in happy-dom.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}));

import { NewNoteDialog } from './NewNoteDialog';

describe('NewNoteDialog Escape (CK-7)', () => {
  let root: Root;
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('Escape closes the dialog without sending', () => {
    const sendNote = vi.fn(async () => ({ ok: true as const, data: null }));
    act(() => {
      root.render(<NewNoteDialog sendNote={sendNote} />);
    });
    const open = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'New note',
    );
    if (!open) {
      throw new Error('the New note trigger is missing');
    }
    act(() => {
      open.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(document.body.textContent).toContain('Tell the people who make Pigeon');

    // The browser translates Escape on a native dialog into a `cancel`
    // event; happy-dom does not, so simulate the browser's translation.
    const dialog = document.querySelector('dialog');
    act(() => {
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true, bubbles: true }));
    });
    expect(document.body.textContent).not.toContain('Tell the people who make Pigeon');
    expect(sendNote).not.toHaveBeenCalled();
  });
});
