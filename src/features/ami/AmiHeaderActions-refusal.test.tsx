/**
 * B2's pause surface: a refused pause/resume draws the designed words in
 * place — the failure notice under the control, announced as an alert —
 * never the error boundary the thrown refusal used to crash into, never a
 * silent refresh on a no-op. Rendered in happy-dom with the router
 * stubbed.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { AmiHeaderActions } from './AmiHeaderActions';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';

const refused = async () => ({ ok: false as const, error: NOT_OWNER_REFUSAL });

describe('AmiHeaderActions refusal contract (B2)', () => {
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

  it('a refused pause draws the designed words in place, never a refresh', async () => {
    const onPause = vi.fn(refused);
    act(() => {
      root.render(<AmiHeaderActions paused={false} onPause={onPause} onResume={refused} />);
    });
    const pause = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Pause Ami',
    );
    if (!pause) throw new Error('the Pause Ami button is missing');
    await act(async () => {
      pause.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(NOT_OWNER_REFUSAL);
    // The refused act changed nothing: the screen does not pretend it did.
    expect(refresh).not.toHaveBeenCalled();
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it('a refused resume draws the same words for the paused state', async () => {
    const onResume = vi.fn(refused);
    act(() => {
      root.render(<AmiHeaderActions paused onPause={refused} onResume={onResume} />);
    });
    const resume = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Resume Ami',
    );
    if (!resume) throw new Error('the Resume Ami button is missing');
    await act(async () => {
      resume.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(NOT_OWNER_REFUSAL);
    expect(refresh).not.toHaveBeenCalled();
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});
