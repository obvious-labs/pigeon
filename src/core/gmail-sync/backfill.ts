/**
 * The one-time past-mail backfill (OD-5 P2): the onboarding past-mail
 * choice's window becomes sorted conversations through the same intake
 * path the continuous sync (P1) and the Resend webhook use — one writer,
 * one dedup rule. Ami is deliberately not passed to the intake: backfilled
 * mail is history the workspace read up, not an arrival to answer.
 *
 * Cursor discipline is the backfill's contract with the continuous sync
 * (decision 0018): the cursor initializes to the mailbox's CURRENT history
 * id BEFORE the window imports, never after. Everything before that marker
 * is the backfill's to own; everything after it, the per-minute cycle's —
 * so mail arriving while the window imports is replayed by the first cron
 * cycle and deduped on the provider message id, whichever path stored it.
 * An existing cursor is never moved: the sync already owns "from now on"
 * from where it stands.
 *
 * Idempotency rides the intake-identity index (migration 0017): a re-run
 * re-lists the window and every already-stored message id comes back as a
 * replay (`created: false`), so a re-callable action cannot double-import.
 */
import type { AnyDb } from '@/data-access/types';
import { intakeEmail } from '@/core/conversations/email-intake';
import { getConnectorByKind } from '@/data-access/inbox';
import {
  getGmailHistoryCursor,
  listStoredGmailMessageIds,
  setGmailHistoryCursor,
} from '@/data-access/gmail-sync';
import { ensureFreshGmailToken } from '../connectors/gmail-token';
import { createGmailSyncAdapter, type GmailSyncAdapter } from './gmail-sync-adapter';
import { toInboundEvent } from './service';
import type { AdapterMode } from '@/integrations/modes';

/** How each past-mail choice maps onto a Gmail `newer_than` window. */
const WINDOW_DAYS = { last_7_days: 7, last_30_days: 30 } as const;

export type BackfillChoice = keyof typeof WINDOW_DAYS;

export function isBackfillChoice(choice: string): choice is BackfillChoice {
  return choice in WINDOW_DAYS;
}

/** What one backfill run did. `ran: false` means there was nothing to do. */
export interface GmailBackfillResult {
  /** False for from_now_on, emulated mode, or no connected connector. */
  ran: boolean;
  /** Window messages that became (or joined) conversations. */
  imported: number;
  /** Drafts (no sender), foreign recipients, and already-stored replays. */
  skipped: number;
  /**
   * True when the run covered the whole window — every message imported
   * or honestly skipped. False when the per-run budget stopped it first;
   * the caller then releases the claim so the next cycle resumes, and
   * stamps only after a pass that ran to completion.
   */
  completed: boolean;
}

/** The backfill's injectable seam: tests hand an adapter, not a network. */
export interface GmailBackfillDeps {
  adapter?: GmailSyncAdapter;
  now?: Date;
  fetchImpl?: typeof fetch;
  /** Test override of the per-run budget; production uses MAX_MESSAGES_PER_RUN. */
  maxMessages?: number;
}

/**
 * The per-run work budget. A run fetches and intakes at most this many
 * messages, sequentially — one format=full read in flight at a time. The
 * bound is what makes the rerun interruption-safe in BOTH ways it can be
 * killed: memory (one multi-MB marketing mail held at once, never a
 * Promise.all fan-out over twenty) and time (a full budget is a handful
 * of round-trips, far under the route's 60s maxDuration). A run that
 * exhausts the budget reports `completed: false` and releases its claim;
 * the next minute's sweep re-claims and resumes — a window larger than
 * the budget finishes across cycles instead of blowing the function.
 * 20 messages per run keeps the sweep clean while a 7-day window like
 * the 2026-12-09 incident's completes in two cycles.
 */
const MAX_MESSAGES_PER_RUN = 20;

export async function runPastMailBackfill(
  db: AnyDb,
  organizationId: string,
  choice: string,
  deps: GmailBackfillDeps & { mode?: AdapterMode } = {},
): Promise<GmailBackfillResult> {
  // From now on owns nothing historical — the continuous sync's first
  // cycle initializes the cursor and reads forward (P1's behavior).
  if (!isBackfillChoice(choice)) {
    return { ran: false, imported: 0, skipped: 0, completed: true };
  }

  const connection = await getConnectorByKind(db, organizationId, 'gmail');
  if (!connection || connection.state !== 'connected') {
    // C5's refusal, as the sync's: nothing connected, nothing imported.
    return { ran: false, imported: 0, skipped: 0, completed: true };
  }
  if (deps.mode === 'emulated') {
    // The scripted double has no durable mailbox history to list; the
    // choice's live proof is the deployed walk (C2's verifying test).
    return { ran: false, imported: 0, skipped: 0, completed: true };
  }

  const accessToken = await ensureFreshGmailToken(db, organizationId, {
    now: deps.now,
    fetchImpl: deps.fetchImpl,
    throwOnDecryptionError: true,
  });
  if (!accessToken) {
    throw new Error(
      `gmail backfill: connector for workspace ${organizationId} holds no access token`,
    );
  }

  const adapter =
    deps.adapter ?? createGmailSyncAdapter({ accessToken, fetchImpl: deps.fetchImpl });

  // Initialize the cursor BEFORE importing (see module comment): the marker
  // that splits "the backfill's past" from "the sync's future". An existing
  // cursor is left standing — never moved forward, never backward.
  const cursor = await getGmailHistoryCursor(db, organizationId);
  if (cursor === undefined) {
    const current = await adapter.currentHistoryId();
    await setGmailHistoryCursor(db, { organizationId, historyId: current });
  }

  const messageIds = await adapter.listWindow(WINDOW_DAYS[choice]);

  // Resume check before any fetch: ids already stored (an earlier pass's
  // imports) are counted as replays and never re-fetched, so a resumed
  // run spends its budget only on what is actually missing. Intake's
  // provider-message-id dedup stays the backstop for the race between
  // this check and the fetch.
  const storedIds = await listStoredGmailMessageIds(db, organizationId, messageIds);
  const pending = messageIds.filter((id) => !storedIds.has(id));
  let imported = 0;
  let skipped = messageIds.length - pending.length; // already-stored replays
  const budget = Math.min(pending.length, deps.maxMessages ?? MAX_MESSAGES_PER_RUN);
  for (const id of pending.slice(0, budget)) {
    // One message at a time — the bounded memory and time profile the
    // unbatched Promise.all fan-out lacked (see MAX_MESSAGES_PER_RUN).
    const message = await adapter.fetchFull(id);
    if (!message) {
      // A draft or calendar invite — no sender, no conversation.
      skipped += 1;
      continue;
    }
    // No Ami model: backfilled mail is never answered (P2's scope).
    const result = await intakeEmail(db, toInboundEvent(message));
    if (result.ok && result.created) {
      imported += 1;
    } else {
      skipped += 1;
    }
  }
  return { ran: true, imported, skipped, completed: budget === pending.length };
}
