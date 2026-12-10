// The design-system Dialog owns Escape (the Dec 9 directive). The browser
// fires a NON-BUBBLING `cancel` event on a showModal() dialog when Escape is
// pressed, so React's delegated onCancel prop never fires — the native dialog
// closed behind React's back, leaving the DialogScrim mounted and any
// deep-link param stale (the 2026-12-10 checker walk's two drifts on the
// pigeonhole dialogs). These tests dispatch the real event shape —
// non-bubbling, cancelable, on the dialog element — in happy-dom.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { Dialog, DialogScrim } from '@design/components/Dialog';

/**
 * The browser's Escape path for a showModal() dialog: a cancelable,
 * non-bubbling `cancel` event fired at the dialog element itself.
 */
function pressEscapeOnDialog(host: HTMLElement): boolean {
  const dialog = host.querySelector('dialog');
  expect(dialog, 'the dialog element rendered').toBeTruthy();
  const event = new Event('cancel', { cancelable: true, bubbles: false });
  act(() => {
    dialog!.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

describe('the Dialog Escape path (the library owns Escape)', () => {
  let host: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  const render = (ui: React.ReactNode) => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    act(() => root.render(ui));
  };

  it('hands Escape to the owner: onClose runs and the native dismissal is prevented', () => {
    const onClose = vi.fn();
    render(
      <Dialog title="New pigeonhole" onClose={onClose}>
        <p>body</p>
      </Dialog>,
    );
    expect(pressEscapeOnDialog(host)).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('tears down the scrim with the dialog (drift 2 regression)', () => {
    function Host() {
      const [open, setOpen] = useState(true);
      if (!open) return null;
      return (
        <>
          <DialogScrim />
          <Dialog title="Edit Bug" onClose={() => setOpen(false)}>
            <p>body</p>
          </Dialog>
        </>
      );
    }
    render(<Host />);
    expect(host.querySelector('.pg-scrim')).toBeTruthy();
    act(() => pressEscapeOnDialog(host));
    // Cancel's contract, applied to Escape: the whole dialog subtree —
    // scrim included — unmounts. A stuck scrim intercepts every page click.
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
  });

  it('closes an alert dialog on Escape exactly as Cancel does (PR #255 re-walk)', () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Cancel Flock?" alert onClose={onClose}>
        <p>body</p>
      </Dialog>,
    );
    expect(pressEscapeOnDialog(host)).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('unmounts an alert dialog subtree — scrim included — on Escape', () => {
    function Host() {
      const [open, setOpen] = useState(true);
      if (!open) return null;
      return (
        <>
          <DialogScrim />
          <Dialog title="Disconnect Slack?" alert onClose={() => setOpen(false)}>
            <p>body</p>
          </Dialog>
        </>
      );
    }
    render(<Host />);
    expect(host.querySelector('.pg-scrim')).toBeTruthy();
    act(() => pressEscapeOnDialog(host));
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
  });

  it('does nothing on Escape when no owner is wired (closes only through its buttons)', () => {
    render(
      <Dialog title="Find">
        <p>body</p>
      </Dialog>,
    );
    expect(pressEscapeOnDialog(host)).toBe(true);
    // Still mounted: React owns the visibility, and nobody asked it to close.
    expect(host.querySelector('dialog')).toBeTruthy();
  });
});
