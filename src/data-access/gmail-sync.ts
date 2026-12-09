/**
 * Gmail history-sync data access (OD-5): the historyId cursor's reads and
 * writes, and the workspace enumeration the per-minute sweep needs. Same
 * shape as the other data-access modules — every workspace-scoped function
 * takes `organizationId` and filters on it. The cursor lives on the
 * connector row (decision D2): Gmail's history API replays every change
 * after it, so the row — not the process — is the sync's memory.
 */
import { and, eq, isNotNull } from 'drizzle-orm';

import { connector } from '@/db/schema';
import type { AnyDb } from './types';

/**
 * The stored historyId cursor for one workspace's gmail connector.
 * Undefined when the workspace has no gmail connector or no cursor yet —
 * both mean the next cycle initializes the cursor instead of resuming.
 */
export async function getGmailHistoryCursor(
  db: AnyDb,
  organizationId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ gmailHistoryId: connector.gmailHistoryId })
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')))
    .limit(1);
  return rows[0]?.gmailHistoryId ?? undefined;
}

/**
 * Persist the cursor after a cycle applied its changes. Written only after
 * the messages are stored: a crash before this write re-reads the same
 * window next cycle and dedupes on the intake-identity index (C4's
 * no-gaps-no-doubles rule, at-least-once by construction).
 */
export async function setGmailHistoryCursor(
  db: AnyDb,
  input: { organizationId: string; historyId: string },
): Promise<void> {
  await db
    .update(connector)
    .set({ gmailHistoryId: input.historyId })
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, 'gmail')));
}

/**
 * The workspaces the sync sweep polls: every organization whose gmail
 * connector is connected and holds a token. Only ids — the per-workspace
 * cycle re-reads what it needs.
 */
export async function listGmailSyncWorkspaces(db: AnyDb): Promise<string[]> {
  const rows = await db
    .selectDistinct({ organizationId: connector.organizationId })
    .from(connector)
    .where(
      and(
        eq(connector.kind, 'gmail'),
        eq(connector.state, 'connected'),
        isNotNull(connector.accessToken),
      ),
    );
  return rows.map((row) => row.organizationId);
}
