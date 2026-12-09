/**
 * The Gmail history sync service (OD-5, D1): one workspace's poll cycle.
 * Reads the mailbox's changes since the stored historyId cursor through the
 * Gmail adapter, maps each new message onto the same `InboundEmailEvent`
 * the webhook intake consumes, and calls `intakeEmail` directly — one
 * intake path, one dedup rule (C1, C3). The cursor is written back only
 * after the cycle's messages are stored, so a crashed or redeployed cycle
 * re-reads its window and dedupes rather than skipping (C4, D4).
 *
 * The entry point P2's backfill builds on is `syncGmailWorkspace` — a clean
 * named export that takes the db, the workspace and its dependencies.
 */
import type { AnyDb } from '@/data-access/types';
import { intakeEmail } from '@/core/conversations/email-intake';
import type { AmiModel } from '@/integrations/ami/types';
import type { SyncedGmailMessage } from '@/integrations/gmail/api';
import { GmailHistoryExpiredError } from '@/integrations/gmail/api';
import {
  claimGmailBackfill,
  getGmailHistoryCursor,
  getOrganizationPastMailChoice,
  listGmailSyncWorkspaces,
  releaseGmailBackfillClaim,
  setGmailHistoryCursor,
} from '@/data-access/gmail-sync';
import { getConnectorByKind } from '@/data-access/inbox';
import { getOrganization } from '@/data-access/workspace';
import { ensureFreshGmailToken } from '../connectors/gmail-token';
import { createGmailSyncAdapter, type GmailSyncAdapter } from './gmail-sync-adapter';
import { isBackfillChoice, runPastMailBackfill } from './backfill';

/** What one workspace's cycle did. Counts are honest, not cumulative. */
export interface GmailSyncResult {
  /** Messages Gmail reported as added since the cursor. */
  listed: number;
  /** Messages that became (or joined) conversations. */
  stored: number;
  /** Messages skipped: no sender (drafts), or already stored (replays). */
  skipped: number;
  /** Whether this cycle initialized the cursor instead of resuming. */
  initialized: boolean;
}

/** The sync deps the cycle and the sweep take. */
export interface GmailSyncDeps {
  /** Tests inject the adapter; production builds it from the connector row. */
  adapter?: GmailSyncAdapter;
  /**
   * Per-workspace adapter factory (the sweep uses it; tests inject faults
   * for one workspace only). Takes precedence over `adapter` when given.
   */
  buildAdapter?: (organizationId: string) => GmailSyncAdapter;
  /** Tests pin the clock and the fetch the token refresh uses. */
  now?: Date;
  fetchImpl?: typeof fetch;
  /** The Ami model intake answers arrivals with; defaults to none. */
  ami?: AmiModel;
}

/**
 * One poll cycle for one workspace. Throws on adapter failure — the cron
 * route's job is to log and let the next cycle retry from the unchanged
 * cursor (D4); nothing here swallows an error.
 */
export async function syncGmailWorkspace(
  db: AnyDb,
  organizationId: string,
  deps: GmailSyncDeps = {},
): Promise<GmailSyncResult> {
  const connection = await getConnectorByKind(db, organizationId, 'gmail');
  if (!connection || connection.state !== 'connected') {
    // C5's other half: a workspace whose connector vanished mid-stream is
    // not synced, not failed — the same refusal intake itself applies.
    return { listed: 0, stored: 0, skipped: 0, initialized: false };
  }

  const accessToken = await ensureFreshGmailToken(db, connection, {
    now: deps.now,
    fetchImpl: deps.fetchImpl,
  });
  if (!accessToken) {
    // A connected row without a token cannot read; the next cycle retries
    // after whatever repairs the credential. Logged by the caller.
    throw new Error(`gmail sync: connector for workspace ${organizationId} holds no access token`);
  }

  const adapter =
    deps.buildAdapter?.(organizationId) ??
    deps.adapter ??
    createGmailSyncAdapter({ accessToken, fetchImpl: deps.fetchImpl });
  await maybeRerunConsumedBackfill(db, organizationId, connection, adapter, deps.now);
  return runSyncCycle(db, organizationId, adapter, deps.ami);
}

/**
 * The C2 rerun (todo_1KGxAgII, 2026-12-09): a workspace whose past-mail
 * choice was consumed BEFORE the backfill code deployed — the choice saved,
 * setup finished, the cursor initialized by the first sync cycle, but the
 * window never imported and no error surfaced. The old one-time re-save
 * guard offers no re-run for a finished workspace, so the fix rides the
 * path that already runs every minute for every connected workspace.
 *
 * The consumed shape is exactly: a stored backfillable choice, finished
 * setup, and a null `gmail_backfill_ran_at` marker. New saves stamp the
 * marker in `savePastMailChoice`, so the null marker + finished setup
 * combination only exists for choices consumed pre-deploy. The rerun runs
 * the same backfill P2's save runs — shared intake, provider-message-id
 * dedup — and the claim (the marker flipped under a row lock, in a
 * transaction) is taken BEFORE the window lists, so two concurrent poll
 * cycles cannot double import: one claims, the other sees the claim and
 * moves on. A failed rerun releases its claim, so the next cycle retries
 * the window — at-least-once, like every sync failure (D4); whatever the
 * failed run stored dedupes on the provider message id.
 */
async function maybeRerunConsumedBackfill(
  db: AnyDb,
  organizationId: string,
  connection: NonNullable<Awaited<ReturnType<typeof getConnectorByKind>>>,
  adapter: GmailSyncAdapter,
  now?: Date,
): Promise<void> {
  if (connection.gmailBackfillRanAt !== null) return;

  const [choice, organization] = await Promise.all([
    getOrganizationPastMailChoice(db, organizationId),
    getOrganization(db, organizationId),
  ]);
  if (!organization?.setupFinishedAt) return; // Setup still open: save owns the backfill.
  if (!choice || !isBackfillChoice(choice)) return; // from_now_on, or never chosen.

  const claimed = await claimGmailBackfill(db, organizationId, now ?? new Date());
  if (!claimed) return; // A concurrent cycle holds the claim; not this cycle's window.

  try {
    const result = await runPastMailBackfill(db, organizationId, choice, {
      adapter,
      ...(now === undefined ? {} : { now }),
    });
    console.info(
      `gmail sync: backfill rerun for workspace ${organizationId} ` +
        `(choice ${choice} consumed before the backfill deployed): ` +
        `imported ${result.imported}, skipped ${result.skipped}.`,
    );
  } catch (error) {
    // A failed window import releases the claim: the next cycle retries,
    // at-least-once like every other sync failure (D4). The provider
    // message-id dedup makes the retry a no-op for whatever stored.
    await releaseGmailBackfillClaim(db, organizationId);
    throw error;
  }
}

/**
 * The cycle itself, against any adapter (the real API helper or a test
 * double). Cursor discipline: initialize when absent, resume when present,
 * write only after storing.
 */
async function runSyncCycle(
  db: AnyDb,
  organizationId: string,
  adapter: GmailSyncAdapter,
  ami?: AmiModel,
): Promise<GmailSyncResult> {
  const cursor = await getGmailHistoryCursor(db, organizationId);

  // No cursor yet (first cycle after connect, or a legacy row): this cycle
  // only initializes — the next cycle replays from it. Initializing to the
  // mailbox's current history id without importing anything is what keeps
  // "from now on" honest; P2's backfill owns the past window instead.
  if (cursor === undefined) {
    const current = await adapter.currentHistoryId();
    await setGmailHistoryCursor(db, { organizationId, historyId: current });
    return { listed: 0, stored: 0, skipped: 0, initialized: true };
  }

  let messageIds: string[];
  let nextHistoryId: string | undefined;
  try {
    const listed = await adapter.listSince(cursor);
    messageIds = listed.messageIds;
    nextHistoryId = listed.nextHistoryId;
  } catch (error) {
    if (error instanceof GmailHistoryExpiredError) {
      // The cursor predates Gmail's retention: re-initialize and let the
      // next cycle resume from the fresh cursor. Nothing is skipped — the
      // window the old cursor covered is gone from Gmail too.
      const current = await adapter.currentHistoryId();
      await setGmailHistoryCursor(db, { organizationId, historyId: current });
      return { listed: 0, stored: 0, skipped: 0, initialized: true };
    }
    throw error;
  }

  let stored = 0;
  let skipped = 0;
  for (const id of messageIds) {
    const message = await adapter.fetchFull(id);
    if (!message) {
      skipped += 1;
      continue;
    }
    const result = await intakeEmail(db, toInboundEvent(message), ami);
    if (!result.ok) {
      // unknown_recipient / connector_not_connected: the mail is not this
      // workspace's to file (a forwarded thread, a revoked connector).
      // Count it skipped; the cursor still advances past it.
      skipped += 1;
      continue;
    }
    if (result.created) {
      stored += 1;
    } else {
      // A replay of a message the webhook path (or an earlier cycle)
      // already stored — C3's dedup, working.
      skipped += 1;
    }
  }

  // Written only after every message in the window is stored (or honestly
  // skipped): a crash above leaves the cursor unchanged and the next cycle
  // re-reads the window, deduping on the intake-identity index (C4).
  if (nextHistoryId !== undefined) {
    await setGmailHistoryCursor(db, { organizationId, historyId: nextHistoryId });
  }
  return { listed: messageIds.length, stored, skipped, initialized: false };
}

/** The mapping the two intake paths share: a Gmail message is an inbound event. */
export function toInboundEvent(message: SyncedGmailMessage) {
  return {
    from: message.from,
    to: message.to,
    subject: message.subject,
    body: message.body,
    // The Gmail message id is the delivery identity (C3): webhook and sync
    // deliveries of one mail dedupe on the same key.
    messageId: message.id,
    threadId: message.threadId,
    receivedAt: message.receivedAt,
  };
}

/**
 * The sweep the per-minute cron calls: every workspace with a connected
 * gmail connector, one cycle each. One workspace's failure is logged and
 * does not stop the others (D4); the failed workspace's cursor is
 * unchanged, so its next cycle retries the same window.
 */
export async function syncGmailEverywhere(
  db: AnyDb,
  deps: GmailSyncDeps = {},
): Promise<{ workspaces: number; stored: number; failed: number }> {
  const organizationIds = await listGmailSyncWorkspaces(db);
  let stored = 0;
  let failed = 0;
  for (const organizationId of organizationIds) {
    try {
      const result = await syncGmailWorkspace(db, organizationId, deps);
      stored += result.stored;
    } catch (error) {
      failed += 1;
      console.error(`gmail sync: workspace ${organizationId} failed; retries next cycle.`, error);
    }
  }
  return { workspaces: organizationIds.length, stored, failed };
}
