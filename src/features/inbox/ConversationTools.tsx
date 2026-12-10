'use client';

/**
 * The conversation's tools (W-17, W-18): Done/Reopen, the Snooze menu and
 * the Move menu. Each menu is the library MenuPopover (woc_dsMenu1), which
 * owns open/close, Escape, outside-click close, keyboard navigation, focus
 * return and edge flipping; on the phone (under 800px) it opens a bottom
 * sheet instead, because a long menu next to a 390px thumb is a mis-tap
 * waiting to happen. The actions live in actions.ts and revalidate the
 * page, so the counts and rows follow on their own.
 */
import { MenuPopover } from '@design/components/Menu';
import {
  assignConversationAction,
  markDoneAction,
  moveConversationAction,
  reopenConversationAction,
  snoozeConversationAction,
} from './actions';

export interface ConversationToolsProps {
  conversationId: string;
  isDone: boolean;
  /** The snooze choices, already worded for the current time. */
  snoozeChoices: { key: string; label: string }[];
  /** The other pigeonholes, for Move. */
  moveTargets: { id: string; name: string }[];
  /** The workspace's members, for Assign (W-16). */
  assignTargets: { id: string; name: string }[];
}

export function ConversationTools({
  conversationId,
  isDone,
  snoozeChoices,
  moveTargets,
  assignTargets,
}: ConversationToolsProps) {
  const snoozeChoice_ = (key: string) => {
    void snoozeConversationAction({ conversationId, choice: key });
  };
  const moveChoice = (pigeonholeId: string) => {
    void moveConversationAction({ conversationId, pigeonholeId });
  };
  const assignChoice = (assigneeId: string) => {
    void assignConversationAction({ conversationId, assignedToId: assigneeId });
  };
  const toggleDone = () => {
    if (isDone) {
      void reopenConversationAction({ conversationId });
    } else {
      void markDoneAction({ conversationId });
    }
  };

  return (
    <div className="pg-conversation-tools">
      {/* The assign menu works in every state, done included: picking a
          person hands them the conversation (W-16). */}
      <MenuPopover
        title="Assign to"
        label="Assign to"
        sheet
        sheetTitle="Assign to"
        trigger={(props) => (
          <button type="button" className="pg-btn pg-btn--tool" {...props}>
            Assign
          </button>
        )}
      >
        {assignTargets.map((target) => (
          <button
            key={target.id}
            type="button"
            role="menuitem"
            className="pg-menu-item"
            onClick={() => assignChoice(target.id)}
          >
            {target.name}
          </button>
        ))}
      </MenuPopover>
      {/* The done state keeps Move alone: Reopen lives in the done notice
          under the thread, as #inbox-done-reopen draws it. */}
      {!isDone ? (
        <button type="button" className="pg-btn pg-btn--tool" onClick={toggleDone}>
          Done
        </button>
      ) : null}
      {!isDone ? (
        <MenuPopover
          title="Snooze until"
          label="Snooze until"
          sheet
          sheetTitle="Snooze until"
          trigger={(props) => (
            <button type="button" className="pg-btn pg-btn--tool" {...props}>
              Snooze
            </button>
          )}
        >
          {snoozeChoices.map((choice) => (
            <button
              key={choice.key}
              type="button"
              role="menuitem"
              className="pg-menu-item"
              onClick={() => snoozeChoice_(choice.key)}
            >
              {choice.label}
            </button>
          ))}
        </MenuPopover>
      ) : null}
      <MenuPopover
        title="Move to"
        label="Move to"
        sheet
        sheetTitle="Move to"
        trigger={(props) => (
          <button type="button" className="pg-btn pg-btn--tool" {...props}>
            Move
          </button>
        )}
      >
        {moveTargets.map((target) => (
          <button
            key={target.id}
            type="button"
            role="menuitem"
            className="pg-menu-item"
            onClick={() => moveChoice(target.id)}
          >
            {target.name}
          </button>
        ))}
      </MenuPopover>
    </div>
  );
}
