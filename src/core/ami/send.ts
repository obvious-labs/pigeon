/**
 * The reply send path (W-23..W-27, W-31, W-32): approve into a 10-second
 * undo window, dispatch through the provider once, undo while it holds,
 * take over, edit, retry. One pending-send mechanism carries Ami's drafts
 * and a person's own composer reply (W-27); the draft row's state machine
 * (draft → pending_send → sent | failed, or set_aside) is the source of
 * truth the conversation screen renders.
 */
import {
  addMessage,
  approveDraft,
  claimDueDraftForDispatch,
  createAmiDraft,
  editDraft as editDraftRow,
  failStaleSendingDrafts,
  getConversation,
  getCustomer,
  getDraftById,
  getFirstIncomingRoute,
  listDuePendingDrafts,
  markConversationTakenOver,
  markDraftRefunded,
  markDraftSendFailed,
  markDraftSent,
  recordActivity,
  retryDraftForSend,
  setDraftAside,
  undoDraftSend,
} from '@/data-access/inbox';
import { getPigeonholeById } from '@/data-access/conversations';
import { effectiveAutonomy } from './autonomy';
import { getOrganizationRow } from '@/data-access/ami';
import { STRIPE_REFUND_CAP_USD } from '@/integrations/stripe/types';
import type { RefundOutcome } from '@/integrations/stripe/types';
import { DeadlineError, raceDeadline } from '@/integrations/deadline';
import type { GmailConnector } from '@/integrations/gmail/types';
import type { SlackConnector } from '@/integrations/slack/types';
import type { StripeConnector } from '@/integrations/stripe/types';
import type { AnyDb } from '@/data-access/types';

import { AMI_COPY } from './copy';

/**
 * The providers a send can reach. Tests pass doubles; edges pass live ones.
 * A connector is absent when no real adapter exists for the environment's
 * mode (decision 0008: adapters own mode) — the send degrades honestly
 * instead of the edge throwing at construction.
 */
export interface AmiSendConnectors {
  stripe?: StripeConnector;
  gmail?: GmailConnector;
  slack?: SlackConnector;
}

export type ApproveOutcome =
  | 'pending'
  | 'not_found'
  | 'cant_be_done'
  | 'refund_over_cap'
  /** AL-1: the hole is Draft only — the send is the person's, not Ami's. */
  | 'draft_only';

/**
 * The connectors a sweep dispatches through: a fixed set (tests, one
 * workspace's flush) or a per-organization builder (the catch-all cron,
 * which serves every workspace's own stored tokens — Gmail's consent token
 * W-39, Slack's bot token C-11).
 */
export type AmiSendConnectorsProvider =
  AmiSendConnectors | ((db: AnyDb, organizationId: string) => Promise<AmiSendConnectors>);

async function connectorsFor(
  provider: AmiSendConnectorsProvider,
  db: AnyDb,
  organizationId: string,
): Promise<AmiSendConnectors> {
  return typeof provider === 'function' ? provider(db, organizationId) : provider;
}

/**
 * Approve a draft (W-24): it holds pending through the undo window, then
 * dispatches. The refund checkbox is the person's tick (W-23); a refund
 * over the connector cap is refused loudly — Ami may never offer one past
 * the cap (W-29).
 */
export async function approveDraftForSend(
  db: AnyDb,
  input: {
    organizationId: string;
    draftId: string;
    approvedById: string;
    refundApproved: boolean;
    now?: Date;
  },
): Promise<ApproveOutcome> {
  const now = input.now ?? new Date();
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  // AL-1: Draft only promises the person makes the send. An Ami-authored
  // draft in such a hole never goes out on an approve tap — the person
  // sends it themselves (sendDraftAsPerson), or takes over. The gate reads
  // the hole through effectiveAutonomy (the #247 class): a legacy stored
  // level on a reserved hole must not open the send gate either.
  // A person's own reply draft is untouched: it is already their send.
  if (draft.senderType === 'ami') {
    const conversationRow = await getConversation(db, input.organizationId, draft.conversationId);
    const hole = conversationRow
      ? await getPigeonholeById(db, input.organizationId, conversationRow.pigeonholeId)
      : undefined;
    if (hole && effectiveAutonomy(hole.nameKey, hole.autonomy) === 'draft_only') {
      return 'draft_only';
    }
  }
  if (input.refundApproved && (draft.refundAmountCents ?? 0) / 100 > STRIPE_REFUND_CAP_USD) {
    // A-15: a refused refund is an outcome the screen draws, never a raw
    // throw — the approval edge used to 500 here and the card showed
    // nothing a person could act on (Q-4).
    return 'refund_over_cap';
  }
  const approved = await approveDraft(db, {
    organizationId: input.organizationId,
    draftId: input.draftId,
    approvedById: input.approvedById,
    refundApproved: input.refundApproved,
    undoDeadline: new Date(now.getTime() + AMI_COPY.undoWindowSeconds * 1000),
  });
  return approved ? 'pending' : 'cant_be_done';
}

export type UndoOutcome = 'undone' | 'not_found' | 'too_late';

/** Undo inside the window (W-25): the draft is back as it was. */
export async function undoDraftWithinWindow(
  db: AnyDb,
  input: { organizationId: string; draftId: string; undoneById: string },
): Promise<UndoOutcome> {
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  const undone = await undoDraftSend(db, {
    organizationId: input.organizationId,
    draftId: input.draftId,
    undoneById: input.undoneById,
  });
  return undone ? 'undone' : 'too_late';
}

export type DispatchOutcome =
  | 'sent'
  | 'failed'
  | 'not_due'
  | 'gone'
  | 'no_route'
  | 'no_provider'
  /**
   * A-16: the provider accepted, but the claim was gone — the stale-claim
   * sweep failed the draft, or a Try again's dispatch holds it now. The
   * loser wrote nothing to the thread; the reply may still have gone out
   * through the first dispatch, so the honest state is the interrupted
   * words, never a second send.
   */
  | 'lost_claim';

/**
 * The words a recovered dead claim carries: the send was cut loose between
 * claiming and completing, and a crash after the provider answered is
 * possible, so the honest state is failed-with-a-may-not-have-gone-out and
 * the person decides on Try again with the thread in view (W-31).
 */
const INTERRUPTED_SEND_WORDS =
  'The send was interrupted before it could finish, so it may not have gone out.';

/**
 * Send one claimed draft through its conversation's channel, exactly once.
 * The claim (claimDueDraftForDispatch) is the send-once lock: the winner
 * talks to the provider, everyone else gets not_due or gone. A provider
 * refusal rolls the draft to failed (W-31) — nothing lands in the thread
 * as sent.
 */
export async function dispatchDraft(
  db: AnyDb,
  connectors: AmiSendConnectors,
  input: { organizationId: string; draftId: string; now?: Date },
): Promise<DispatchOutcome> {
  const now = input.now ?? new Date();
  const claimed = await claimDueDraftForDispatch(db, { draftId: input.draftId, now });
  if (!claimed) {
    const draft = await getDraftById(db, input.organizationId, input.draftId);
    if (!draft) return 'gone';
    if (draft.status === 'pending_send' && draft.undoDeadline && draft.undoDeadline > now) {
      return 'not_due';
    }
    return 'gone';
  }

  const conversationRow = await getConversation(db, input.organizationId, claimed.conversationId);
  if (!conversationRow) {
    await markDraftSendFailed(db, { draftId: claimed.id, failureMessage: 'Conversation is gone.' });
    return 'failed';
  }

  // A-14: pausing Ami must stop a send already queued (W-43's logged
  // promise: nothing is drafted or sent while paused). The pause is
  // re-read at dispatch, not trusted from approve time — a person can
  // pause inside the undo window, after the approval. The claim rolls
  // back to failed with the person's own words, so the draft waits
  // visibly instead of going out behind the pause.
  const orgRow = await getOrganizationRow(db, input.organizationId);
  if (orgRow?.amiPausedAt != null) {
    await markDraftSendFailed(db, {
      draftId: claimed.id,
      failureMessage: AMI_COPY.pausedSendFailure,
    });
    return 'failed';
  }

  // Route by the channel the customer wrote through; a chat conversation's
  // reply is the message row itself — the widget polls for it.
  const route = await getFirstIncomingRoute(db, input.organizationId, claimed.conversationId);
  const channel = route.channel;

  // D-2: the refund executes BEFORE the send commits. In real mode a refund
  // that ran after the send threw past the sweep and silently never
  // happened — a false success on a money path. Here a failed refund (any
  // code, including a thrown fault) rolls the draft to failed with the
  // honest words and the reply is never sent; the person retries with the
  // thread in view. No Stripe connection at all keeps the PR #61 behavior:
  // the reply sends and the refund is recorded as not run.
  let refundOutcome: RefundOutcome | undefined;
  if (claimed.refundApproved && claimed.refundAmountCents && claimed.refundChargeId) {
    if (!connectors.stripe) {
      refundOutcome = { ok: false, code: 'unknown_charge', reason: 'no Stripe connection' };
      // PR #61's contract: the reply still goes out and the not-run refund
      // is recorded, never thrown.
      await recordActivity(db, {
        organizationId: input.organizationId,
        conversationId: claimed.conversationId,
        action: 'refunded',
        actorType: 'user',
        actorUserId: claimed.approvedById,
        detail: 'Stripe did not refund: no Stripe connection',
      });
    } else {
      try {
        const refund = await connectors.stripe.createRefund({
          chargeId: claimed.refundChargeId,
          amountUsd: claimed.refundAmountCents / 100,
          approvedBy: claimed.approvedById,
        });
        if (refund.ok) {
          // The refund is spent: the draft stops carrying its charge so a
          // Try again after a later send failure cannot refund twice. Its
          // activity record lands now — the money moved, whatever the send
          // does next.
          await markDraftRefunded(db, { draftId: claimed.id });
          await recordActivity(db, {
            organizationId: input.organizationId,
            conversationId: claimed.conversationId,
            action: 'refunded',
            actorType: 'user',
            actorUserId: claimed.approvedById,
            detail: `Refunded $${(claimed.refundAmountCents! / 100).toFixed(2)} in Stripe (${refund.refundId}).`,
          });
        }
        refundOutcome = refund;
      } catch (error) {
        // A thrown fault (down, refused, revoked) is a refund failure with
        // the fault's own words — the same honesty as an outcome refusal.
        refundOutcome = {
          ok: false,
          code: 'refund_failed',
          reason: error instanceof Error ? error.message : 'The refund did not settle.',
        };
      }
      if (!refundOutcome.ok) {
        const failureMessage = `Stripe did not refund: ${refundOutcome.reason}`;
        await markDraftSendFailed(db, { draftId: claimed.id, failureMessage });
        await recordActivity(db, {
          organizationId: input.organizationId,
          conversationId: claimed.conversationId,
          action: 'refunded',
          actorType: 'user',
          actorUserId: claimed.approvedById,
          detail: failureMessage,
        });
        return 'failed';
      }
    }
  }

  let providerFailure: string | undefined;
  let externalThreadId: string | undefined;
  try {
    if (channel === 'gmail') {
      if (!connectors.gmail) {
        providerFailure = 'No Gmail connection to send through.';
      } else if (route.externalThreadId) {
        // W-39: the reply carries its recipient and subject with it — the
        // customer's address and the conversation's subject — so the
        // provider gets a complete request assembled from the thread.
        const customerRow = await getCustomer(db, input.organizationId, conversationRow.customerId);
        if (!customerRow?.email) {
          providerFailure = 'No recipient to send to.';
        } else {
          const result = await connectors.gmail.sendReply({
            threadId: route.externalThreadId,
            to: customerRow.email,
            subject: `Re: ${conversationRow.subject}`,
            text: claimed.body,
          });
          if (result.ok) {
            externalThreadId = route.externalThreadId;
          } else {
            providerFailure = result.reason;
          }
        }
      } else {
        providerFailure = 'No Gmail thread to reply in.';
      }
    } else if (channel === 'chat') {
      // A-12: a chat conversation's reply is the message row itself — the
      // widget polls for it. No external provider is in the loop, so the
      // send completes without one. A chat thread opened by Talk to a
      // person carries no Gmail thread, and the old gmail-default route
      // refused it with "No Gmail thread to reply in." (C-8).
      externalThreadId = route.externalThreadId ?? undefined;
    } else if (channel === 'slack') {
      if (!connectors.slack) {
        providerFailure = 'No Slack connection to send through.';
      } else if (route.externalThreadId) {
        // C-11: the reply carries its channel and thread with it — Slack's
        // chat.postMessage takes both, and a thread ts alone cannot be
        // resolved back to a channel.
        const result = await connectors.slack.postReply({
          channelId: route.externalChannelId,
          threadId: route.externalThreadId,
          text: claimed.body,
        });
        if (result.ok) {
          externalThreadId = route.externalThreadId;
        } else {
          providerFailure = result.reason;
        }
      } else {
        providerFailure = 'No Slack thread to reply in.';
      }
    }
  } catch (error) {
    // A provider fault (down, refused) must leave the draft visibly failed,
    // never crash the dispatcher (W-31).
    providerFailure = error instanceof Error ? error.message : 'The provider failed.';
  }

  if (providerFailure) {
    await markDraftSendFailed(db, { draftId: claimed.id, failureMessage: providerFailure });
    return 'failed';
  }

  // The provider accepted: the send-once lock closes here. The sent stamp,
  // the thread message and the log line commit together — a send that
  // crashed between them would show sent with no reply in the thread.
  // A-16: the stamp is conditional on the claim still standing. A send
  // that ran past the stale-claim window (a provider over 60 seconds)
  // was already failed by the sweep, and a Try again may hold the claim
  // now; the loser writes nothing to the thread and reports honestly —
  // the reply may have gone out, so the words are the interrupted ones
  // the person already saw, not a second copy of the reply.
  let claimHeld = false;
  await db.transaction(async (tx) => {
    // The claim's own stamp is the identity (A-16): only the dispatch
    // whose claim still stands completes.
    claimHeld = await markDraftSent(tx, { draftId: claimed.id, claimedAt: claimed.sentAt! });
    if (!claimHeld) return;
    await addMessage(tx, {
      id: crypto.randomUUID(),
      organizationId: input.organizationId,
      conversationId: claimed.conversationId,
      direction: 'outgoing',
      channel,
      body: claimed.body,
      sentByType: claimed.senderType,
      sentByUserId: claimed.senderType === 'user' ? claimed.approvedById : null,
      approvedByUserId: claimed.senderType === 'ami' ? claimed.approvedById : null,
      externalThreadId: externalThreadId ?? null,
      externalChannelId: route.externalChannelId,
      createdAt: now,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: claimed.conversationId,
      action: 'sent',
      actorType: claimed.senderType,
      actorUserId: claimed.senderType === 'user' ? claimed.approvedById : null,
    });
  });
  if (!claimHeld) {
    return 'lost_claim';
  }

  return 'sent';
}

/** Sweep every due pending send (the catch-up cron's flush, W-24/W-27). */
export async function dispatchDueDrafts(
  db: AnyDb,
  connectors: AmiSendConnectorsProvider,
  now?: Date,
): Promise<{ sent: number; failed: number }> {
  const at = now ?? new Date();
  // Dead claims from crashed dispatches go to the honest failed state
  // before the sweep dispatches anything new, so "Sent" never outlives a
  // send nothing confirmed (W-31).
  await failStaleSendingDrafts(db, { now: at, failureMessage: INTERRUPTED_SEND_WORDS });
  const due = await listDuePendingDrafts(db, at);
  let sent = 0;
  let failed = 0;
  for (const { draft, conversation: conversationRow } of due) {
    // A-6: one workspace's broken token (a Gmail refresh Google refuses,
    // say) must not take down the sweep — or every other workspace's send
    // with it. Each draft's dispatch is its own try/catch; the failure is
    // logged and counted, and the sweep moves on.
    try {
      const outcome = await dispatchDraft(
        db,
        await connectorsFor(connectors, db, conversationRow.organizationId),
        {
          organizationId: conversationRow.organizationId,
          draftId: draft.id,
          now: at,
        },
      );
      if (outcome === 'sent') sent += 1;
      if (outcome === 'failed') failed += 1;
    } catch (error) {
      failed += 1;
      console.error(
        `send sweep: dispatch failed for draft ${draft.id} ` +
          `(workspace ${conversationRow.organizationId}); the sweep continues.`,
        error,
      );
    }
  }
  return { sent, failed };
}

/** Flush any due pending send on one conversation before its screen renders. */
async function flushDueDraftForConversation(
  db: AnyDb,
  connectors: AmiSendConnectorsProvider,
  input: { organizationId: string; conversationId: string; now?: Date },
): Promise<void> {
  const at = input.now ?? new Date();
  // Same recovery as the cron sweep: a person opening the stuck
  // conversation gets the honest failed card even where the cron has not
  // run since the crash (W-31).
  await failStaleSendingDrafts(db, { now: at, failureMessage: INTERRUPTED_SEND_WORDS });
  const due = await listDuePendingDrafts(db, at);
  for (const { draft, conversation: conversationRow } of due) {
    if (draft.conversationId !== input.conversationId) continue;
    if (conversationRow.organizationId !== input.organizationId) continue;
    // A-6: the same isolation the cron sweep applies — one broken token
    // fails this conversation's send honestly instead of crashing the
    // conversation page's flush.
    try {
      await dispatchDraft(db, await connectorsFor(connectors, db, input.organizationId), {
        organizationId: input.organizationId,
        draftId: draft.id,
        now: at,
      });
    } catch (error) {
      console.error(
        `send flush: dispatch failed for draft ${draft.id}; the page still renders.`,
        error,
      );
    }
  }
}

/**
 * The render-path flush budget (the detail page's stuck-Loading fix,
 * 2026-12-09): failStaleSendingDrafts is an UPDATE over sending drafts, so a
 * row lock another session holds — the dispatch cron's own writes — suspends
 * it with no deadline, and the page streamed its Loading shell forever: no
 * failed request, no error, only revision polls. The flush is a person's
 * catch-up, never load-bearing (the every-minute dispatch cron is the
 * catch-all), so on the render path it races this budget and loses honestly:
 * the screen renders whatever state is committed, and the cron owns the send.
 */
const FLUSH_RENDER_BUDGET_MS = 5_000;

/**
 * The flush a conversation screen may await: the full flush, raced against
 * the render budget. A timeout leaves the due send to the dispatch cron and
 * resolves — an await on the render path can delay a response, never
 * suspend it (the deadline rule, integrations/deadline.ts).
 */
export async function flushDueDraftForConversationWithinBudget(
  db: AnyDb,
  connectors: AmiSendConnectorsProvider,
  input: { organizationId: string; conversationId: string; now?: Date; budgetMs?: number },
): Promise<void> {
  await raceDeadline(
    flushDueDraftForConversation(db, connectors, input),
    input.budgetMs ?? FLUSH_RENDER_BUDGET_MS,
    () => new DeadlineError('The send catch-up did not finish in time; rendering without it.'),
  ).catch((error: unknown) => {
    if (!(error instanceof DeadlineError)) throw error;
    console.warn(`ami flush: render budget elapsed (${input.conversationId}).`, error);
  });
}

export type TakeOverOutcome = 'taken' | 'not_found';

/**
 * Take it from here (W-27): Ami steps back, the person owns the reply.
 * A-5: the take-over also marks the conversation itself — the taken-over
 * state arrival intake and the catch-up cron respect, so Ami neither
 * re-sorts nor drafts on this conversation again.
 */
export async function takeOverDraft(
  db: AnyDb,
  input: { organizationId: string; draftId: string; takenById: string },
): Promise<TakeOverOutcome> {
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  // The take-over, its conversation mark and the log line commit together
  // or not at all.
  return db.transaction(async (tx) => {
    const taken = await setDraftAside(tx, {
      organizationId: input.organizationId,
      draftId: input.draftId,
    });
    if (!taken) {
      return 'not_found' as const;
    }
    await markConversationTakenOver(tx, {
      organizationId: input.organizationId,
      conversationId: draft.conversationId,
      takenById: input.takenById,
      takenAt: new Date(),
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: draft.conversationId,
      action: 'handed_off',
      actorType: 'user',
      actorUserId: input.takenById,
      detail: 'Took over from Ami.',
    });
    return 'taken' as const;
  });
}

export type EditOutcome = 'edited' | 'not_found';

/**
 * The person's send of Ami's draft under Draft only (AL-1, W-28): the draft
 * is adopted as a person draft — senderType 'user' — and enters the same
 * pending-send undo window as any composer reply, so it goes out under the
 * person's name, never Ami's. The adoption is one transaction: Ami's row is
 * set aside (exactly one active draft, W-27) and the person's copy carries
 * the same body, so a crash between the two writes strands neither.
 * The refund-cap guard rides the approve that follows, as for any send.
 */
export async function sendDraftAsPerson(
  db: AnyDb,
  input: {
    organizationId: string;
    draftId: string;
    senderId: string;
    refundApproved: boolean;
    now?: Date;
  },
): Promise<ApproveOutcome> {
  const now = input.now ?? new Date();
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  // Only an Ami-authored draft needs adopting; a person draft is already
  // their send and approves directly.
  if (draft.senderType === 'user') {
    return approveDraftForSend(db, { ...input, approvedById: input.senderId });
  }
  const conversationRow = await getConversation(db, input.organizationId, draft.conversationId);
  const hole = conversationRow
    ? await getPigeonholeById(db, input.organizationId, conversationRow.pigeonholeId)
    : undefined;
  // The gate the card renders: Draft only adopts and sends as the person;
  // Never Ami and No reply never reach a draft at all (the arrival gates),
  // so the only level left here approves as any other hole does.
  if (hole && effectiveAutonomy(hole.nameKey, hole.autonomy) !== 'draft_only') {
    return 'cant_be_done';
  }
  // The same refund-cap guard every send passes (W-29), before any write.
  if (input.refundApproved && (draft.refundAmountCents ?? 0) / 100 > STRIPE_REFUND_CAP_USD) {
    return 'refund_over_cap';
  }
  // The adoption and its approval commit together or not at all — the
  // composer reply's shape (W-27): Ami's row set aside, the person's copy
  // carrying the same body into the pending-send undo window.
  return db.transaction(async (tx) => {
    const setAside = await setDraftAside(tx, {
      organizationId: input.organizationId,
      draftId: draft.id,
    });
    if (!setAside) {
      return 'cant_be_done' as const;
    }
    const adopted = await createAmiDraft(tx, {
      organizationId: input.organizationId,
      conversationId: draft.conversationId,
      body: draft.body,
      senderType: 'user',
      refundAmountCents: draft.refundAmountCents ?? undefined,
      refundChargeId: draft.refundChargeId ?? undefined,
    });
    const approved = await approveDraft(tx, {
      organizationId: input.organizationId,
      draftId: adopted.id,
      approvedById: input.senderId,
      refundApproved: input.refundApproved,
      undoDeadline: new Date(now.getTime() + AMI_COPY.undoWindowSeconds * 1000),
    });
    return approved ? ('pending' as const) : ('cant_be_done' as const);
  });
}

/** Edit the draft (W-26): what is sent is the edited text, and the log says who. */
export async function editDraftBody(
  db: AnyDb,
  input: { organizationId: string; draftId: string; body: string; editedById: string },
): Promise<EditOutcome> {
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  // The edit and its log line commit together or not at all.
  return db.transaction(async (tx) => {
    const edited = await editDraftRow(tx, {
      organizationId: input.organizationId,
      draftId: input.draftId,
      body: input.body,
      editedById: input.editedById,
    });
    if (!edited) {
      return 'not_found' as const;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: edited.conversationId,
      action: 'edited',
      actorType: 'user',
      actorUserId: input.editedById,
    });
    return 'edited' as const;
  });
}

/**
 * The person's own reply from the composer (W-27): it goes out under their
 * name after the same undo window, via the same dispatch.
 */
export async function sendComposerReply(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    body: string;
    senderId: string;
    now?: Date;
  },
): Promise<{ draftId: string } | undefined> {
  const now = input.now ?? new Date();
  // The conversation id is client-supplied (W-27's composer); a reply may
  // only land on a conversation the caller's workspace owns. Without this,
  // a foreign id sends to another workspace's customer and discards its
  // pending draft.
  const conversationRow = await getConversation(db, input.organizationId, input.conversationId);
  if (!conversationRow) {
    return undefined;
  }
  // The composer's three writes — the draft, its approval and the log line —
  // commit together or not at all (W-27): a half-applied reply would set
  // aside the old draft with nothing pending to send.
  return db.transaction(async (tx) => {
    const draft = await createAmiDraft(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      body: input.body,
      senderType: 'user',
    });
    // The same pending-send mechanism as an approved Ami draft (W-27): the
    // composer reply holds through the undo window, then dispatches.
    await approveDraft(tx, {
      organizationId: input.organizationId,
      draftId: draft.id,
      approvedById: input.senderId,
      refundApproved: false,
      undoDeadline: new Date(now.getTime() + AMI_COPY.undoWindowSeconds * 1000),
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      action: 'drafted',
      actorType: 'user',
      actorUserId: input.senderId,
      detail: 'Wrote the reply.',
    });
    return { draftId: draft.id };
  });
}

export type RetryOutcome = 'pending' | 'not_found' | 'cant_be_done' | 'draft_only';

/** Try again (W-31): a refused send re-enters the undo window and dispatches. */
export async function retryFailedDraft(
  db: AnyDb,
  input: { organizationId: string; draftId: string; now?: Date },
): Promise<RetryOutcome> {
  const now = input.now ?? new Date();
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return 'not_found';
  }
  // AL-1: the same promise the approve tap carries — a Draft only hole
  // never sends Ami's words, and a retry is an Ami send. The person's own
  // Send (sendDraftAsPerson) stays the way out; the draft stays failed.
  if (draft.senderType === 'ami') {
    const conversationRow = await getConversation(db, input.organizationId, draft.conversationId);
    const hole = conversationRow
      ? await getPigeonholeById(db, input.organizationId, conversationRow.pigeonholeId)
      : undefined;
    if (hole && effectiveAutonomy(hole.nameKey, hole.autonomy) === 'draft_only') {
      return 'draft_only';
    }
  }
  const retried = await retryDraftForSend(db, {
    organizationId: input.organizationId,
    draftId: input.draftId,
    undoDeadline: new Date(now.getTime() + AMI_COPY.undoWindowSeconds * 1000),
  });
  return retried ? 'pending' : 'cant_be_done';
}
