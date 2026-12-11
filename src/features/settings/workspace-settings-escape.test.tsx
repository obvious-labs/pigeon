// The destructive confirmation dialogs must close on Escape exactly as
// Cancel does (the Dec 9 decision; the library owns the gesture). The
// checker walk on issue #332 found the three destructive call sites had
// not wired the owner, so Escape stood down on exactly the dialogs where
// it matters most. This test covers the workspace-deletion call site with
// the real event shape: a cancelable, NON-BUBBLING `cancel` event at the
// dialog element, the dispatch the design-system escape suite uses.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { WorkspaceSettingsScreen } from './WorkspaceSettingsScreen';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const noopAction = async () => ({ ok: true as const, data: null });

describe('the workspace-deletion dialog closes on Escape (the Dec 9 alert contract)', () => {
  let host: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('closes on Escape and tears the dialog down with the scrim', async () => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    await act(async () => {
      root.render(
        <WorkspaceSettingsScreen
          currentName="Bird Seed"
          rename={noopAction}
          deleteWorkspace={{ run: noopAction }}
        />,
      );
    });
    // The card renders with the deletion act; open its dialog.
    const open = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Delete this workspace',
    );
    expect(open).toBeDefined();
    await act(async () => {
      open!.click();
    });
    expect(host.querySelector('dialog')).toBeTruthy();
    expect(host.querySelector('.pg-scrim')).toBeTruthy();
    const event = new Event('cancel', { cancelable: true, bubbles: false });
    await act(async () => {
      host.querySelector('dialog')!.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
  });
});
