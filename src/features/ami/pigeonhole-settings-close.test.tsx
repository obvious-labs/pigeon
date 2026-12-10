/**
 * CK-7's pigeonhole-dialog regression: Escape closes the dialog (the
 * wiring existed) and closing — Cancel or the key — also strips the
 * ?new=1 deep link from the address, so a reload after Cancel does not
 * reopen the dialog. Rendered in happy-dom with the router stubbed.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
}));

import { PigeonholeSettingsScreen, type PigeonholeRowView } from './PigeonholeSettingsScreen';

const noAction = vi.fn(async () => ({ ok: true as const, data: null }));

const hole: PigeonholeRowView = {
  id: 'hole-1',
  name: 'Billing',
  nameKey: 'billing',
  description: 'Money in and out.',
  marker: 'urgent',
  goesTo: 'Wren',
  goesToValue: 'user-1',
  autonomy: 'Draft only',
  autonomyValue: 'draft_only',
};

const base = {
  holes: [hole],
  members: [{ id: 'user-1', name: 'Wren Castellanos' }],
  goesToOptions: [
    { value: 'ami', label: 'Ami' },
    { value: 'everyone', label: 'Everyone' },
    { value: 'nobody', label: 'Nobody' },
    { value: 'user-1', label: 'Wren Castellanos' },
  ],
  addPigeonhole: noAction,
  editPigeonhole: noAction,
  suggestion: null,
  addSuggestedPigeonhole: noAction,
  trySorting: vi.fn(async () => ({
    holeName: 'Billing',
    why: 'it is about money',
    next: 'Create it?',
  })),
};

describe('PigeonholeSettingsScreen close (CK-7)', () => {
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
    vi.clearAllMocks();
  });

  it('Escape closes the new dialog', () => {
    act(() => {
      root.render(<PigeonholeSettingsScreen {...base} openNew />);
    });
    expect(document.body.textContent).toContain('New pigeonhole');
    expect(document.body.textContent).toContain('Ami sorts by the description');

    // The browser translates Escape on a native dialog into a `cancel`
    // event; happy-dom does not, so simulate the browser's translation.
    const dialog = document.querySelector('dialog');
    act(() => {
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true, bubbles: true }));
    });
    // The dialog's fields are gone; only the screen behind it remains.
    expect(document.querySelector('.pg-dialog')).toBeNull();
  });

  it('closing clears the ?new=1 deep link so a reload stays closed', () => {
    act(() => {
      root.render(<PigeonholeSettingsScreen {...base} openNew />);
    });
    const cancel = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Cancel',
    );
    if (!cancel) {
      throw new Error('the Cancel button is missing');
    }
    act(() => {
      cancel.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(replace).toHaveBeenCalledWith('/pigeonhole-settings', { scroll: false });
  });
});
