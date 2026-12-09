'use client';

/**
 * The conversation's tools (W-17, W-18): Done/Reopen, the Snooze menu and
 * the Move menu. On the desktop the menus hang under their buttons as in
 * the prototype; on the phone (under 800px) each opens a bottom sheet,
 * because a long menu next to a 390px thumb is a mis-tap waiting to
 * happen. The actions live in actions.ts and revalidate the page, so the
 * counts and rows follow on their own.
 */
import { useEffect, useState } from 'react';
import { Sheet } from '../../../design/system/components/Sheet';
import '../../../design/system/components/dialog.css';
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

function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 799px)');
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

export function ConversationTools({
  conversationId,
  isDone,
  snoozeChoices,
  moveTargets,
  assignTargets,
}: ConversationToolsProps) {
  const phone = useIsPhone();
  const [openMenu, setOpenMenu] = useState<'assign' | 'snooze' | 'move' | null>(null);

  const close = () => setOpenMenu(null);
  const snoozeChoice_ = (key: string) => {
    close();
    void snoozeConversationAction({ conversationId, choice: key });
  };
  const moveChoice = (pigeonholeId: string) => {
    close();
    void moveConversationAction({ conversationId, pigeonholeId });
  };
  const assignChoice = (assigneeId: string) => {
    close();
    void assignConversationAction({ conversationId, assignedToId: assigneeId });
  };
  const toggleDone = () => {
    if (isDone) {
      void reopenConversationAction({ conversationId });
    } else {
      void markDoneAction({ conversationId });
    }
  };

  const snoozeMenu = (
    <div className="pg-menu" role="menu" aria-label="Snooze until">
      <span className="pg-menu-label" aria-hidden="true">
        Snooze until
      </span>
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
    </div>
  );

  const moveMenu = (
    <div className="pg-menu" role="menu" aria-label="Move to">
      <span className="pg-menu-label" aria-hidden="true">
        Move to
      </span>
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
    </div>
  );

  const assignMenu = (
    <div className="pg-menu" role="menu" aria-label="Assign to">
      <span className="pg-menu-label" aria-hidden="true">
        Assign to
      </span>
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
    </div>
  );

  return (
    <div className="pg-conversation-tools">
      {/* The assign menu works in every state, done included: picking a
          person hands them the conversation (W-16). */}
      <span className="pg-move">
        <button
          type="button"
          className="pg-btn pg-btn--tool"
          aria-haspopup="menu"
          aria-expanded={openMenu === 'assign' || undefined}
          onClick={() => setOpenMenu(openMenu === 'assign' ? null : 'assign')}
        >
          Assign
        </button>
        {openMenu === 'assign' ? (
          phone ? (
            <Sheet title="Assign to" onClose={close}>
              {assignTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  className="pg-menu-item"
                  onClick={() => assignChoice(target.id)}
                >
                  {target.name}
                </button>
              ))}
            </Sheet>
          ) : (
            assignMenu
          )
        ) : null}
      </span>
      {/* The done state keeps Move alone: Reopen lives in the done notice
          under the thread, as #inbox-done-reopen draws it. */}
      {!isDone ? (
        <button type="button" className="pg-btn pg-btn--tool" onClick={toggleDone}>
          Done
        </button>
      ) : null}
      {!isDone ? (
        <span className="pg-move">
          <button
            type="button"
            className="pg-btn pg-btn--tool"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'snooze' || undefined}
            onClick={() => setOpenMenu(openMenu === 'snooze' ? null : 'snooze')}
          >
            Snooze
          </button>
          {openMenu === 'snooze' ? (
            phone ? (
              <Sheet title="Snooze until" onClose={close}>
                {snoozeChoices.map((choice) => (
                  <button
                    key={choice.key}
                    type="button"
                    className="pg-menu-item"
                    onClick={() => snoozeChoice_(choice.key)}
                  >
                    {choice.label}
                  </button>
                ))}
              </Sheet>
            ) : (
              snoozeMenu
            )
          ) : null}
        </span>
      ) : null}
      <span className="pg-move">
        <button
          type="button"
          className="pg-btn pg-btn--tool"
          aria-haspopup="menu"
          aria-expanded={openMenu === 'move' || undefined}
          onClick={() => setOpenMenu(openMenu === 'move' ? null : 'move')}
        >
          Move
        </button>
        {openMenu === 'move' ? (
          phone ? (
            <Sheet title="Move to" onClose={close}>
              {moveTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  className="pg-menu-item"
                  onClick={() => moveChoice(target.id)}
                >
                  {target.name}
                </button>
              ))}
            </Sheet>
          ) : (
            moveMenu
          )
        ) : null}
      </span>
      {openMenu !== null && !phone ? (
        <div className="pg-scrim" aria-hidden="true" onClick={close} />
      ) : null}
    </div>
  );
}
