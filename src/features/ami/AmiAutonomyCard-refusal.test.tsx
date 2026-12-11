/**
 * B2's autonomy surface: a refused level change draws the designed words
 * in place at the card's top — announced as an alert, the pills keeping
 * their state — never the error boundary the thrown refusal used to crash
 * into, never a silent refresh on a no-op. Rendered in happy-dom with the
 * router stubbed.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { AmiAutonomyCard } from './AmiAutonomyCard';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';

const refused = async () => ({ ok: false as const, error: NOT_OWNER_REFUSAL });

describe('AmiAutonomyCard refusal contract (B2)', () => {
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

  it('a refused level change draws the designed words in place, never a refresh', async () => {
    const setAutonomy = vi.fn(refused);
    act(() => {
      root.render(
        <AmiAutonomyCard
          autonomy={[{ id: 'hole-1', name: 'Billing', nameKey: 'billing', level: 'draft_only' }]}
          setAutonomy={setAutonomy}
        />,
      );
    });
    const send = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Send',
    );
    if (!send) throw new Error('the Send pill is missing');
    await act(async () => {
      send.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(NOT_OWNER_REFUSAL);
    // The refused write changed nothing: the screen does not pretend it did.
    expect(refresh).not.toHaveBeenCalled();
    expect(setAutonomy).toHaveBeenCalledWith('hole-1', 'send');
  });
});
