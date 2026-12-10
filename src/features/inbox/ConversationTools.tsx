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
  unassignConversationAction,
  unsnoozeConversationAction,
} from './actions';

export interface ConversationToolsProps {
  conversationId: string;
  isDone: boolean;
  /** True while the snooze lasts (W-17): Unsnooze stands in for Snooze. */
  isSnoozed: boolean;
  /** True while someone is assigned (W-16): Unassign joins their name in the menu. */
  isAssigned: boolean;
  /** The snooze choices, already worded for the current time. */
  snoozeChoices: { key: string; label: string }[];
  /** The other pigeonholes, for Move. */
  moveTargets: { id: string; name: string }[];
  /** The pigeonhole the conversation is in now, marked current (#267). */
  currentPigeonhole?: { id: string; name: string } | null;
  /** The workspace's members, for Assign (W-16). */
  assignTargets: { id: string; name: string }[];
}

export function ConversationTools({
  conversationId,
  isDone,
  isSnoozed,
  isAssigned,
  snoozeChoices,
  moveTargets,
  currentPigeonhole,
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
          person hands them the conversation (W-16). Unassign sits above the
          names (CK-6) — a mistaken assignment is not permanent — and only
          when someone actually holds it. */}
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
        {isAssigned ? (
          <button
            type="button"
            role="menuitem"
            className="pg-menu-item"
            onClick={() => {
              void unassignConversationAction({ conversationId });
            }}
          >
            Unassign
          </button>
        ) : null}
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
      {/* A snoozed conversation can be pulled back at once (CK-5): Unsnooze
          stands where Snooze was, so the control keeps its place. */}
      {!isDone && isSnoozed ? (
        <button
          type="button"
          className="pg-btn pg-btn--tool"
          onClick={() => {
            void unsnoozeConversationAction({ conversationId });
          }}
        >
          Unsnooze
        </button>
      ) : null}
      {!isDone && !isSnoozed ? (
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
        {/* The hole the conversation is in now leads the list, marked
            current (#267): you can see where it already is, and picking it
            is an honest no-change, never a fake move. */}
        {currentPigeonhole ? (
          <button
            key={currentPigeonhole.id}
            type="button"
            role="menuitem"
            className="pg-menu-item"
            aria-current="page"
            onClick={() => {}}
          >
            {currentPigeonhole.name}
          </button>
        ) : null}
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
