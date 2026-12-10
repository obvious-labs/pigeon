/**
 * Find (W-19): type text, see the conversations and pigeonholes it names,
 * within one workspace only. An empty result is the UI's "No matches"
 * state — the copy lives here so the criteria's wording has one home.
 */
import type { AnyDb } from '@/data-access/types';
import { findPigeonholesByName } from '@/data-access/inbox';
import { findConversationRows } from '@/data-access/queue';

import { toConversationRow, type ConversationRow } from '../conversations/rows';
import type { PigeonholeSummary } from '../conversations/queue';

/** What the Find sheet shows when nothing matched (W-19). */
export const NO_MATCHES = 'No matches';

export interface FindResults {
  conversations: ConversationRow[];
  pigeonholes: PigeonholeSummary[];
}

export async function findInWorkspace(
  db: AnyDb,
  organizationId: string,
  query: string,
): Promise<FindResults> {
  const text = query.trim();
  if (text === '') {
    return { conversations: [], pigeonholes: [] };
  }
  const [conversationRows, pigeonholeRows] = await Promise.all([
    findConversationRows(db, organizationId, text),
    findPigeonholesByName(db, organizationId, text),
  ]);
  return {
    conversations: conversationRows.map((row) => toConversationRow(row)),
    pigeonholes: pigeonholeRows.map((hole) => ({
      id: hole.id,
      name: hole.name,
      nameKey: hole.nameKey,
      color: hole.color,
      open: 0,
      autonomy: hole.autonomy,
    })),
  };
}
