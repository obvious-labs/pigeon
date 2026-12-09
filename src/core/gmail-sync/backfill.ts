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
import { getGmailHistoryCursor, setGmailHistoryCursor } from '@/data-access/gmail-sync';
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
}

/** The backfill's injectable seam: tests hand an adapter, not a network. */
export interface GmailBackfillDeps {
  adapter?: GmailSyncAdapter;
  now?: Date;
  fetchImpl?: typeof fetch;
}

/**
 * The window fetch, batched: Gmail full reads in small parallel groups —
 * sequential fetches of a 200-message window would spend the server
 * action's function budget one round-trip at a time.
 */
const FETCH_BATCH = 20;

export async function runPastMailBackfill(
  db: AnyDb,
  organizationId: string,
  choice: string,
  deps: GmailBackfillDeps & { mode?: AdapterMode } = {},
): Promise<GmailBackfillResult> {
  // From now on owns nothing historical — the continuous sync's first
  // cycle initializes the cursor and reads forward (P1's behavior).
  if (!isBackfillChoice(choice)) {
    return { ran: false, imported: 0, skipped: 0 };
  }

  const connection = await getConnectorByKind(db, organizationId, 'gmail');
  if (!connection || connection.state !== 'connected') {
    // C5's refusal, as the sync's: nothing connected, nothing imported.
    return { ran: false, imported: 0, skipped: 0 };
  }
  if (deps.mode === 'emulated') {
    // The scripted double has no durable mailbox history to list; the
    // choice's live proof is the deployed walk (C2's verifying test).
    return { ran: false, imported: 0, skipped: 0 };
  }

  const accessToken = await ensureFreshGmailToken(db, connection, {
    now: deps.now,
    fetchImpl: deps.fetchImpl,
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

  let imported = 0;
  let skipped = 0;
  for (let batch = 0; batch < messageIds.length; batch += FETCH_BATCH) {
    const window = messageIds.slice(batch, batch + FETCH_BATCH);
    const messages = await Promise.all(window.map((id) => adapter.fetchFull(id)));
    for (const message of messages) {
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
  }
  return { ran: true, imported, skipped };
}
