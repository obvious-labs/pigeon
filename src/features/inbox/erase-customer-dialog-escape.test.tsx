// The destructive confirmation dialogs must close on Escape exactly as
// Cancel does (the Dec 9 decision; the library owns the gesture). The
// checker walk on issue #332 found the three destructive call sites had
// not wired the owner, so Escape stood down on exactly the dialogs where
// it matters most. This test dispatches the real event shape — a
// cancelable, NON-BUBBLING `cancel` event at the dialog element, the same
// dispatch the design-system escape suite uses — against the erasure
// call site.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { EraseCustomerDialog } from './EraseCustomerDialog';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

/**
 * The host the way the real parent holds it: the parent owns whether the
 * dialog renders, the dialog hands Escape and Cancel to it through
 * onClose.
 */
function EraseHost({ onCloseSpy }: { onCloseSpy?: () => void }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <EraseCustomerDialog
      customerId="c1"
      customerName="Nell Abara"
      conversationCount={2}
      onClose={() => {
        onCloseSpy?.();
        setOpen(false);
      }}
    />
  );
}

/** The browser's Escape path for a showModal() dialog. */
function pressEscape(): boolean {
  const dialog = document.querySelector('dialog');
  expect(dialog, 'the dialog element rendered').toBeTruthy();
  const event = new Event('cancel', { cancelable: true, bubbles: false });
  act(() => {
    dialog!.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

describe('the erasure dialog closes on Escape (the Dec 9 alert contract)', () => {
  let host: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('closes on Escape and tears the dialog down with the scrim', () => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    const onClose = vi.fn();
    act(() => {
      root.render(<EraseHost onCloseSpy={onClose} />);
    });
    expect(host.querySelector('dialog')).toBeTruthy();
    expect(host.querySelector('.pg-scrim')).toBeTruthy();
    expect(pressEscape()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    // The whole subtree unmounts: a stuck scrim intercepts every click.
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
  });

  it('still closes through its own Cancel button beside the Escape path', () => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    const onClose = vi.fn();
    act(() => {
      root.render(<EraseHost onCloseSpy={onClose} />);
    });
    const cancel = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Cancel',
    );
    expect(cancel).toBeDefined();
    act(() => {
      cancel!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(host.querySelector('dialog')).toBeNull();
  });
});
