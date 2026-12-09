/**
 * The sync adapter (OD-5): the narrow read surface the sync cycle needs,
 * bound to the Gmail REST helpers in `@/integrations/gmail/api`. Core calls
 * integrations through this seam so tests inject a double without any
 * network, and so the adapter's mode rules stay in the integration layer.
 */
import {
  fetchGmailMessageFull,
  getProfileHistoryId,
  listGmailHistory,
  listGmailWindow,
  type GmailApiOptions,
} from '@/integrations/gmail/api';

export interface GmailSyncAdapter {
  /** The mailbox's current history id — what a first cycle initializes to. */
  currentHistoryId(): Promise<string>;
  /** Message ids added to the mailbox after a cursor, plus the new cursor. */
  listSince(
    startHistoryId: string,
  ): Promise<{ messageIds: string[]; nextHistoryId: string | undefined }>;
  /**
   * Message ids added within the last `days` days (OD-5 P2) — the
   * backfill's window, which runs before any cursor exists.
   */
  listWindow(days: number): Promise<string[]>;
  /** One message at format=full; null when it has no sender (a draft). */
  fetchFull(id: string): Promise<{
    id: string;
    threadId: string;
    from: string;
    to: string;
    subject: string;
    body: string;
    receivedAt: string;
  } | null>;
}

export function createGmailSyncAdapter(options: GmailApiOptions): GmailSyncAdapter {
  return {
    async currentHistoryId() {
      return getProfileHistoryId(options);
    },
    async listSince(startHistoryId) {
      return listGmailHistory(options, startHistoryId);
    },
    async listWindow(days) {
      return listGmailWindow(options, days);
    },
    async fetchFull(id) {
      return fetchGmailMessageFull(options, id);
    },
  };
}
