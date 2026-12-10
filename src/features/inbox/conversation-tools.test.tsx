/**
 * CK-5 and CK-6's tool regressions: a snoozed conversation shows Unsnooze
 * in Snooze's place, and the Assign menu carries Unassign so a mistaken
 * assignment is not permanent. The buttons are real clicks in happy-dom
 * with the server actions stubbed; the words are pinned because the
 * prototypes fix them (Q-5).
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const actions = vi.hoisted(() => ({
  unsnoozeConversationAction: vi.fn(async () => undefined),
  unassignConversationAction: vi.fn(async () => undefined),
}));
vi.mock('./actions', () => ({
  markDoneAction: vi.fn(async () => undefined),
  moveConversationAction: vi.fn(async () => undefined),
  reopenConversationAction: vi.fn(async () => undefined),
  snoozeConversationAction: vi.fn(async () => undefined),
  assignConversationAction: vi.fn(async () => undefined),
  ...actions,
}));

import { ConversationTools, type ConversationToolsProps } from './ConversationTools';

const base: ConversationToolsProps = {
  conversationId: 'cnv-1',
  isDone: false,
  isSnoozed: false,
  isAssigned: false,
  snoozeChoices: [{ key: 'later_today', label: 'Later today' }],
  moveTargets: [{ id: 'hole-2', name: 'Bug' }],
  assignTargets: [{ id: 'user-1', name: 'Wren Castellanos' }],
};

describe('ConversationTools (CK-5, CK-6)', () => {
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

  it('shows Unsnooze while snoozed and not the Snooze menu', () => {
    act(() => {
      root.render(<ConversationTools {...base} isSnoozed />);
    });
    const buttons = Array.from(document.querySelectorAll('button')).map(
      (button) => button.textContent,
    );
    expect(buttons).toContain('Unsnooze');
    expect(buttons).not.toContain('Snooze');
  });

  it('clicking Unsnooze calls the unsnooze action', () => {
    act(() => {
      root.render(<ConversationTools {...base} isSnoozed />);
    });
    const unsnooze = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Unsnooze',
    );
    if (!unsnooze) {
      throw new Error('the Unsnooze button is missing');
    }
    act(() => {
      unsnooze.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(actions.unsnoozeConversationAction).toHaveBeenCalledWith({
      conversationId: 'cnv-1',
    });
  });

  it('keeps the Snooze menu while not snoozed', () => {
    act(() => {
      root.render(<ConversationTools {...base} />);
    });
    const buttons = Array.from(document.querySelectorAll('button')).map(
      (button) => button.textContent,
    );
    expect(buttons).toContain('Snooze');
    expect(buttons).not.toContain('Unsnooze');
  });

  it('the Assign menu offers Unassign while someone is assigned', () => {
    act(() => {
      root.render(<ConversationTools {...base} isAssigned />);
    });
    const assign = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Assign',
    );
    if (!assign) {
      throw new Error('the Assign trigger is missing');
    }
    act(() => {
      assign.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map(
      (item) => item.textContent,
    );
    expect(items).toEqual(['Unassign', 'Wren Castellanos']);
  });

  it('clicking Unassign calls the unassign action', () => {
    act(() => {
      root.render(<ConversationTools {...base} isAssigned />);
    });
    const assign = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Assign',
    );
    if (!assign) {
      throw new Error('the Assign trigger is missing');
    }
    act(() => {
      assign.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const unassign = Array.from(document.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent === 'Unassign',
    );
    if (!unassign) {
      throw new Error('the Unassign item is missing');
    }
    act(() => {
      unassign.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(actions.unassignConversationAction).toHaveBeenCalledWith({
      conversationId: 'cnv-1',
    });
  });

  it('no Unassign while Nobody holds the conversation', () => {
    act(() => {
      root.render(<ConversationTools {...base} />);
    });
    const assign = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Assign',
    );
    if (!assign) {
      throw new Error('the Assign trigger is missing');
    }
    act(() => {
      assign.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map(
      (item) => item.textContent,
    );
    expect(items).toEqual(['Wren Castellanos']);
  });
});
