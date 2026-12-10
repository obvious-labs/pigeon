'use client';

/**
 * The Reopen act (OD10-09): the done notice's only interactive leaf,
 * split out so ConversationScreen itself renders on the server. A done
 * conversation reopens through the server action; the refresh is the
 * action's own revalidate.
 */
import { reopenConversationAction } from './actions';

export function ReopenButton({ conversationId }: { conversationId: string }) {
  return (
    <button
      type="button"
      className="pg-btn pg-btn--secondary pg-btn--sm"
      onClick={() => void reopenConversationAction({ conversationId })}
    >
      Reopen
    </button>
  );
}
