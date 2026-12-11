/**
 * B2's remove-rule surface: a refused removal (or refused undo) draws the
 * designed words in place in the card — announced as an alert, no Undo
 * toast, no refresh — never the error boundary the thrown refusal used to
 * crash into, never a silent no-op. The add form's refusals (empty,
 * two-sentence, too long) keep their own words and field errors
 * (rule-form.test.tsx); this file pins the gate's sentence. Rendered in
 * happy-dom with the router stubbed.
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { AmiHouseRules } from './AmiHouseRules';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';

const refused = async () => ({ ok: false as const, error: NOT_OWNER_REFUSAL });

function buttonWithLabel(label: string): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll('button')).find(
    (candidate) => candidate.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error(`the ${label} button is missing`);
  return button;
}

describe('AmiHouseRules remove/undo refusal contract (B2)', () => {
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

  it('a refused removal draws the designed words in place, no Undo toast, no refresh', async () => {
    const removeRule = vi.fn(refused);
    act(() => {
      root.render(
        <AmiHouseRules
          rules={[{ id: 'rule-1', text: 'Never offer a discount.' }]}
          addRule={refused}
          removeRule={removeRule}
        />,
      );
    });
    const remove = buttonWithLabel('Remove rule: Never offer a discount.');
    await act(async () => {
      remove.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(NOT_OWNER_REFUSAL);
    // The rule was never removed: no Undo toast may pretend otherwise.
    expect(document.body.textContent).not.toContain('Rule removed');
    expect(refresh).not.toHaveBeenCalled();
    expect(removeRule).toHaveBeenCalledWith('rule-1');
  });

  it('a refused undo draws the same words instead of vanishing', async () => {
    const addRule = vi.fn(refused);
    const removeRule = vi.fn(async () => ({ ok: true as const, data: null }));
    act(() => {
      root.render(
        <AmiHouseRules
          rules={[{ id: 'rule-1', text: 'Never offer a discount.' }]}
          addRule={addRule}
          removeRule={removeRule}
        />,
      );
    });
    // Remove succeeds: the Undo toast appears, held for its five seconds.
    const remove = buttonWithLabel('Remove rule: Never offer a discount.');
    await act(async () => {
      remove.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('Rule removed');
    const undo = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Undo (5)',
    );
    if (!undo) throw new Error('the Undo button is missing');
    await act(async () => {
      undo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(NOT_OWNER_REFUSAL);
  });
});
