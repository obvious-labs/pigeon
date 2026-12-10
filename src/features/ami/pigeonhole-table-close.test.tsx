// The checker walk's drift 1 and drift 2 (2026-12-10), at the page level:
// the sidebar deep-links /pigeonhole-settings?new=1 and the New dialog must
// close exactly the same way on every path — the ?new param leaves the
// address (a reload must not reopen the dialog) and the scrim unmounts.
// These run in happy-dom because the behaviors are DOM events and the URL;
// the rest of the suite stays server-rendered.
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { PigeonholeTable } from './PigeonholeTable';
import type { PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: () => {} }),
}));

import type { PigeonholeRowView } from './PigeonholeSettingsScreen';

const row: PigeonholeRowView = {
  id: 'hole-1',
  name: 'Bug',
  nameKey: 'bug',
  description: 'Something in the product is broken or behaving wrongly.',
  marker: 'bug',
  goesTo: 'Unassigned',
  autonomy: 'Ask first',
  goesToValue: null,
  autonomyValue: 'ask_first',
};

const noopAction = async () => ({ ok: true as const, data: null });

const props = {
  openNew: false,
  holes: [row],
  members: [{ id: 'm1', name: 'Wren Castellanos' }],
  goesToOptions: [{ value: 'm1', label: 'Wren Castellanos' }],
  addPigeonhole: noopAction,
  editPigeonhole: noopAction,
} satisfies Pick<
  PigeonholeSettingsScreenProps,
  'holes' | 'members' | 'goesToOptions' | 'addPigeonhole' | 'editPigeonhole'
> & { openNew: boolean };

function address(path: string) {
  window.history.pushState(null, '', path);
}

/** The browser's Escape path: a cancelable, non-bubbling cancel event. */
function pressEscapeOnDialog(host: HTMLElement): boolean {
  const dialog = host.querySelector('dialog')!;
  expect(dialog, 'the dialog is open').toBeTruthy();
  const event = new Event('cancel', { cancelable: true, bubbles: false });
  act(() => {
    dialog.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

describe('closing the pigeonhole dialogs (checker walk drifts 1 and 2)', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    replace.mockReset();
    address('/pigeonhole-settings');
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const renderTable = (openNew = false) => {
    act(() => root.render(<PigeonholeTable {...props} openNew={openNew} />));
  };

  it('Escape on the deep-linked New dialog clears ?new=1 and removes the scrim', () => {
    address('/pigeonhole-settings?new=1');
    renderTable(true);
    expect(host.querySelector('.pg-scrim')).toBeTruthy();

    act(() => pressEscapeOnDialog(host));

    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
    expect(replace).toHaveBeenCalledWith('/pigeonhole-settings', { scroll: false });
  });

  it('Cancel on the deep-linked New dialog clears ?new=1 and removes the scrim', () => {
    address('/pigeonhole-settings?new=1');
    renderTable(true);

    const cancel = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent === 'Cancel',
    );
    expect(cancel, 'the Cancel button rendered').toBeTruthy();
    act(() => cancel!.click());

    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
    expect(replace).toHaveBeenCalledWith('/pigeonhole-settings', { scroll: false });
  });

  it('Escape on the Edit dialog removes the scrim (drift 2, phone re-walk shape)', () => {
    renderTable(false);
    address('/pigeonhole-settings');

    const editRow = host.querySelector<HTMLElement>('[aria-label="Edit Bug"]')!;
    expect(editRow).toBeTruthy();
    act(() => editRow.click());
    expect(host.querySelector('.pg-scrim')).toBeTruthy();

    act(() => pressEscapeOnDialog(host));

    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
    // No deep link was in play: the address is left alone.
    expect(replace).not.toHaveBeenCalled();
  });

  it('a dialog opened from the table (no deep link) leaves the address alone', () => {
    renderTable(false);

    const addRow = host.querySelector<HTMLElement>('[aria-label="New pigeonhole"]')!;
    act(() => addRow.click());
    const cancel = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent === 'Cancel',
    )!;
    act(() => cancel.click());

    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.pg-scrim')).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });
});
