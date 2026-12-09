/**
 * Gmail history-sync data access (OD-5): the historyId cursor's reads and
 * writes, and the workspace enumeration the per-minute sweep needs. Same
 * shape as the other data-access modules — every workspace-scoped function
 * takes `organizationId` and filters on it. The cursor lives on the
 * connector row (decision D2): Gmail's history API replays every change
 * after it, so the row — not the process — is the sync's memory.
 */
import { and, eq, isNotNull } from 'drizzle-orm';

import { connector, organization } from '@/db/schema';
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

/**
 * The stored past-mail choice for one workspace's gmail-connector
 * workspace: the organization row's `setup_past_mail_choices` (W-6).
 * Undefined when the org does not exist or never saved a choice — both
 * mean the sync rerun has nothing to backfill for.
 */
export async function getOrganizationPastMailChoice(
  db: AnyDb,
  organizationId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ setupPastMailChoices: organization.setupPastMailChoices })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return rows[0]?.setupPastMailChoices ?? undefined;
}

/**
 * Claim the one-time backfill: the marker flips from null to `now` under a
 * row lock taken in a transaction, so two concurrent poll cycles cannot
 * both win. Each transaction reads the connector row `FOR UPDATE` — the
 * second blocks until the first commits, then re-reads the committed
 * marker and refuses. Returns false when the marker is already set (or the
 * connector row vanished): the caller skips the rerun for this cycle.
 */
export async function claimGmailBackfill(
  db: AnyDb,
  organizationId: string,
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: connector.id, gmailBackfillRanAt: connector.gmailBackfillRanAt })
      .from(connector)
      .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')))
      .for('update')
      .limit(1);
    const row = rows[0];
    if (!row || row.gmailBackfillRanAt !== null) return false;
    await tx.update(connector).set({ gmailBackfillRanAt: now }).where(eq(connector.id, row.id));
    return true;
  });
}

/**
 * Release a claim the caller could not honor (the rerun's window import
 * failed): the marker returns to null so the next poll cycle retries, the
 * same at-least-once posture D4 gives the cursor. Never called after a
 * successful run — see claimGmailBackfill for the competing write.
 */
export async function releaseGmailBackfillClaim(db: AnyDb, organizationId: string): Promise<void> {
  await db
    .update(connector)
    .set({ gmailBackfillRanAt: null })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')));
}

/**
 * Stamp the backfill marker unconditionally — the save handler's record
 * that its backfill run happened (P2). Only ever called after a run that
 * returned `ran: true`; see claimGmailBackfill for the sync cycle's
 * competing conditional write.
 */
export async function stampGmailBackfillRan(db: AnyDb, organizationId: string): Promise<void> {
  await db
    .update(connector)
    .set({ gmailBackfillRanAt: new Date() })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')));
}
