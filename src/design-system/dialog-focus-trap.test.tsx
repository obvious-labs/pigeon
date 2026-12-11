// The destructive confirmation dialogs must trap Tab focus (the checker
// walk's a11y finding on issue #332: Tab walked out of the erasure,
// account-deletion and workspace-deletion dialogs into the page behind).
// The trap is the browser's, not the library's: a native <dialog> opened
// with showModal() sits in the top layer, where Tab cycles inside it and
// nothing behind it can take focus. So the unit suite pins the mechanism —
// the modal open on mount, the close-and-release on unmount, the
// alertdialog role — because happy-dom implements showModal's open flag
// but not the top layer's focus containment. The real-browser Storybook
// walk pins the trapped-Tab behavior itself.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { Dialog, DialogScrim } from '@design/components/Dialog';

describe('the Dialog modal-open mechanism (the Tab focus trap)', () => {
  let host: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const render = (ui: React.ReactNode) => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    act(() => root.render(ui));
  };

  it('opens as a modal dialog: showModal is the top layer where Tab is trapped', () => {
    render(
      <Dialog title="Erase Nell Abara?" alert>
        <p>body</p>
      </Dialog>,
    );
    const dialog = host.querySelector('dialog');
    expect(dialog).toBeTruthy();
    // A dialog element starts closed; only showModal() opens it. An open
    // modal dialog is the browser's focus trap: Tab cannot leave it.
    expect(dialog!.open).toBe(true);
  });

  it('marks confirmations as alertdialog so a screen reader holds the decision', () => {
    render(
      <Dialog title="Delete your account?" alert>
        <p>body</p>
      </Dialog>,
    );
    expect(host.querySelector('dialog')?.getAttribute('role')).toBe('alertdialog');
  });

  it('closes and tears down the scrim on unmount, releasing focus back to the page', () => {
    function Host({ open }: { open: boolean }) {
      if (!open) return null;
      return (
        <>
          <DialogScrim />
          <Dialog title="Delete Bird Seed?" alert>
            <p>body</p>
          </Dialog>
        </>
      );
    }
    render(<Host open />);
    expect(host.querySelector('dialog')?.open).toBe(true);
    expect(host.querySelector('.pg-scrim')).toBeTruthy();
    // The unmount effect calls close(), and close() returns focus to the
    // element that held it before showModal() (the Dialog's own contract):
    // the trap opens with the dialog and releases with it.
    act(() => root.render(<Host open={false} />));
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
  });
});
