/**
 * Gmail history-sync data access (OD-5): the historyId cursor's reads and
 * writes, and the workspace enumeration the per-minute sweep needs. Same
 * shape as the other data-access modules — every workspace-scoped function
 * takes `organizationId` and filters on it. The cursor lives on the
 * connector row (decision D2): Gmail's history API replays every change
 * after it, so the row — not the process — is the sync's memory.
 */
import { and, eq, inArray, isNotNull } from 'drizzle-orm';

import { connector, message, organization } from '@/db/schema';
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
 * The window's message ids already stored for this workspace (channel
 * gmail, incoming) — the rerun's cheap resume check. Fetching a full
 * message costs a multi-MB round-trip; consulting the intake-identity
 * index first means a resumed pass spends its budget only on messages
 * that are actually missing. Dedup at intake stays the correctness
 * backstop for anything stored between this check and the fetch.
 */
export async function listStoredGmailMessageIds(
  db: AnyDb,
  organizationId: string,
  externalMessageIds: string[],
): Promise<Set<string>> {
  if (externalMessageIds.length === 0) return new Set();
  const rows = await db
    .select({ externalMessageId: message.externalMessageId })
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'gmail'),
        eq(message.direction, 'incoming'),
        inArray(message.externalMessageId, externalMessageIds),
      ),
    );
  return new Set(
    rows.flatMap((row) => (row.externalMessageId === null ? [] : [row.externalMessageId])),
  );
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
 * The claim's in-flight sentinel: a claim writes this fixed instant into
 * `gmail_backfill_ran_at`, while a completion stamp writes the wall clock —
 * so a reader can always tell a claim (live or dead) from a finished
 * backfill. The column is `timestamptz`, which round-trips the exact
 * instant, so equality is exact. A hard kill between claim and stamp
 * leaves the sentinel standing; the next cycle re-claims over it (see
 * claimGmailBackfill) instead of finding the window silently locked —
 * the 2026-12-09 incident's failure mode, where a real claim timestamp
 * stranded the marker permanently.
 */
const GMAIL_BACKFILL_CLAIM_SENTINEL = new Date(0);

/** True when the marker holds an in-flight claim (live or dead) rather than a completion stamp. */
export function isGmailBackfillClaimInFlight(at: Date | null): boolean {
  return at !== null && at.getTime() === GMAIL_BACKFILL_CLAIM_SENTINEL.getTime();
}

/**
 * Claim the one-time backfill: the marker flips to the in-flight sentinel
 * under a row lock taken in a transaction, so two concurrent poll cycles
 * cannot both win. Each transaction reads the connector row `FOR UPDATE`
 * — the second blocks until the first commits, then re-reads the
 * committed marker and refuses unless it is unset or in-flight (a dead
 * holder's sentinel is re-claimed; a live holder's can only be stolen by
 * two overlapping sweeps, and the intake-identity dedup makes that double
 * pass a no-op). Returns false when a completion stamp stands (or the
 * connector row vanished): the caller skips the rerun for this cycle.
 */
export async function claimGmailBackfill(db: AnyDb, organizationId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: connector.id, gmailBackfillRanAt: connector.gmailBackfillRanAt })
      .from(connector)
      .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')))
      .for('update')
      .limit(1);
    const row = rows[0];
    if (!row) return false;
    // Win when the marker is unset, or when it holds an in-flight claim:
    // a live holder's sentinel is only stolen by two overlapping sweeps,
    // and the intake-identity dedup makes that double pass a no-op
    // (at-least-once); a dead holder's sentinel is exactly the case the
    // re-claim exists for. A completion stamp is never overwritten here.
    if (row.gmailBackfillRanAt !== null && !isGmailBackfillClaimInFlight(row.gmailBackfillRanAt)) {
      return false;
    }
    await tx
      .update(connector)
      .set({ gmailBackfillRanAt: GMAIL_BACKFILL_CLAIM_SENTINEL })
      .where(eq(connector.id, row.id));
    return true;
  });
}

/**
 * Release a claim the caller could not honor: the window pass failed, or
 * its budget stopped it before the window was exhausted. The marker
 * returns to null so the next poll cycle re-claims and continues — the
 * same at-least-once posture D4 gives the cursor. Resumption is cheap:
 * already-imported messages dedupe on the intake-identity index (and the
 * run pre-filters them before fetching). Never called after a full pass —
 * the stamp owns that transition; see claimGmailBackfill for the
 * competing write.
 */
export async function releaseGmailBackfillClaim(db: AnyDb, organizationId: string): Promise<void> {
  await db
    .update(connector)
    .set({ gmailBackfillRanAt: null })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')));
}

/**
 * Stamp the backfill marker with the completion time — the record that a
 * FULL pass over the window finished (every message imported or honestly
 * skipped), never a claim. Only ever called after a run whose window was
 * exhausted; a run the budget stopped releases instead (see
 * releaseGmailBackfillClaim). See claimGmailBackfill for the sync cycle's
 * competing conditional write.
 */
export async function stampGmailBackfillRan(db: AnyDb, organizationId: string): Promise<void> {
  await db
    .update(connector)
    .set({ gmailBackfillRanAt: new Date() })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'gmail')));
}
