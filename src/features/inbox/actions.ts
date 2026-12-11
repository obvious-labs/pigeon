'use server';

/**
 * The inbox's server actions (W-17, W-18): snooze, done, reopen and move.
 * Each resolves the signed-in person's workspace server-side — the client
 * never supplies an organization id — and lets core do the work; the
 * data-access layer writes the activity log line. Every action parses its
 * input with Zod and returns the one ActionResult envelope.
 *
 * The route refresh comes from `next/cache`'s `refresh()` (the re-audit's
 * fix for the stale `revalidatePath('/inbox')` calls — `/inbox` has no
 * page): one call re-renders the current route server-side, so the counts
 * and rows follow without a reload (W-20's other half) and the client
 * components carry no `router.refresh()` of their own.
 */
import { refresh } from 'next/cache';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import {
  approveDraftForSend,
  editDraftBody,
  retryFailedDraft,
  sendComposerReply,
  sendDraftAsPerson,
  takeOverDraft,
  undoDraftWithinWindow,
} from '@/core/ami/send';
import { runSendKick } from '@/core/jobs/kicks';
import { answerConversation, askAmiOutcome } from '@/core/ami/answer';
import { amiModelForWorkspace } from '@/core/ami/connectors';
import {
  assign,
  move,
  markDone,
  reopen,
  queueAddressForConversation,
  snooze,
  unassign,
  unsnooze,
  loopInTeammate,
} from '@/core/conversations/actions';
import { snoozeChoice } from '@/core/conversations/snooze';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { getHandoffForConversation } from '@/core/inbox/data';
import { actionOk, actionInputFail, type ActionResult } from '@/core/shared/action-result';
import {
  requireOwnerContext,
  requireWritableSeat,
  requireWorkspaceContext,
} from '@/auth/workspace';
import { eraseCustomer, ERASE_CUSTOMER_MISMATCH } from '@/core/customers/erasure';

/**
 * The seat lockout's edge (W-71): every reply action checks the
 * gate first — after a downgrade to Fledgling only the owner and the person
 * who joined first may answer customers, so the gate runs before any core
 * call touches a row.
 */
async function writableContext() {
  const context = await requireWorkspaceContext();
  await requireWritableSeat(context);
  return context;
}

/**
 * Follow the write with a redirect to the conversation's current address
 * (CK-1): the address is read from the rows, so a stale tab — an old
 * underscore spelling, or a hole the conversation has since left — lands
 * on the current address after the action instead of re-rendering its
 * stale route into the app's 404. Skipped when the conversation is gone
 * (another workspace's, or deleted): the refresh above has already
 * updated the screen, and inventing an address would 404 anyway.
 */
async function redirectAfterAction(
  db: Parameters<typeof queueAddressForConversation>[0],
  organizationId: string,
  conversationId: string,
): Promise<void> {
  const address = await queueAddressForConversation(db, organizationId, conversationId);
  if (address) {
    redirect(address);
  }
}

/** A conversation id the client hands over: a non-empty string. */
const ConversationId = z.string().min(1);

/** The Snooze menu's three keys (W-17), the domain's own choice set. */
const SnoozeChoiceInput = z.enum(['later_today', 'tomorrow_morning', 'next_monday']);

/** The answer-work outcome (T4, W-23..W-27, W-31), as the client draws it. */
export type AnswerActionOutcome =
  | 'ok'
  | 'not_found'
  | 'cant_be_done'
  | 'too_late'
  | 'model_down'
  | 'refund_over_cap'
  /** Draft only — the approve tap is refused; the person sends it. */
  | 'draft_only';

export async function snoozeConversationAction(input: {
  conversationId: string;
  choice: string;
}): Promise<ActionResult<null>> {
  const parsed = z
    .object({ conversationId: ConversationId, choice: SnoozeChoiceInput })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();

  const { db, organizationId, userId } = await requireWorkspaceContext();
  // The target instant is computed in the viewer's zone (the one the menu's
  // words promise — "Later today" means the reader's today), falling back to
  // the demo workspace's UTC off Vercel.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const picked = snoozeChoice(parsed.data.choice, new Date(), timeZone);
  if (!picked) {
    throw new Error(`unknown snooze choice "${parsed.data.choice}"`);
  }
  await snooze(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    until: picked.until,
    userId,
  });
  refresh();
  // Follow the write to the conversation's current address (CK-1, from main);
  // when it is gone the refresh above has already updated the screen.
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

/** Unsnooze (W-17): the conversation returns to its queue at once. */
export async function unsnoozeConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult<null>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();

  const { db, organizationId, userId } = await requireWorkspaceContext();
  await unsnooze(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    userId,
  });
  refresh();
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

export async function markDoneAction(input: {
  conversationId: string;
}): Promise<ActionResult<null>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await markDone(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    userId,
  });
  refresh();
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

export async function reopenConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult<null>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await reopen(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    userId,
  });
  refresh();
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

export async function assignConversationAction(input: {
  conversationId: string;
  assignedToId: string;
}): Promise<ActionResult<null>> {
  const parsed = z
    .object({ conversationId: ConversationId, assignedToId: ConversationId })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await assign(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    assignedToId: parsed.data.assignedToId,
    userId,
  });
  refresh();
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

/** Unassign (CK-6): the Assign menu's way back to Nobody. */
export async function unassignConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult<null>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();

  const { db, organizationId, userId } = await requireWorkspaceContext();
  await unassign(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    userId,
  });
  refresh();
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

export async function moveConversationAction(input: {
  conversationId: string;
  pigeonholeId: string;
}): Promise<ActionResult<null>> {
  const parsed = z
    .object({ conversationId: ConversationId, pigeonholeId: ConversationId })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await move(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    pigeonholeId: parsed.data.pigeonholeId,
    userId,
  });
  refresh();
  // Follow the conversation to its current queue's address (CK-1, from main):
  // the address is read from the rows, never trusted from the client.
  await redirectAfterAction(db, organizationId, parsed.data.conversationId);
  return actionOk(null);
}

/**
 * The answer-work actions (T4, W-23..W-27, W-31): approve, edit, take over,
 * undo, retry, the composer send and Ask Ami. Each resolves the workspace
 * server-side and hands the outcome back, so the client's state card can
 * show the drawn conflict and too-late states instead of guessing.
 */
export async function approveDraftAction(input: {
  draftId: string;
  refundApproved: boolean;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z
    .object({ draftId: ConversationId, refundApproved: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const outcome = await approveDraftForSend(db, {
    organizationId,
    draftId: parsed.data.draftId,
    approvedById: userId,
    refundApproved: parsed.data.refundApproved,
  });
  // The send kick: the approval is the pipeline's beat on Vercel
  // Hobby — due sends flush now and again when this one's undo window
  // closes, instead of waiting for a clock Hobby does not allow.
  after(() => runSendKick(db));
  refresh();
  return actionOk(outcome === 'pending' ? 'ok' : outcome);
}

export async function undoDraftAction(input: {
  draftId: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z.object({ draftId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const outcome = await undoDraftWithinWindow(db, {
    organizationId,
    draftId: parsed.data.draftId,
    undoneById: userId,
  });
  refresh();
  return actionOk(outcome === 'undone' ? 'ok' : outcome);
}

export async function editDraftAction(input: {
  draftId: string;
  body: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z
    .object({ draftId: ConversationId, body: z.string().max(20_000) })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const outcome = await editDraftBody(db, {
    organizationId,
    draftId: parsed.data.draftId,
    body: parsed.data.body,
    editedById: userId,
  });
  refresh();
  return actionOk(outcome === 'edited' ? 'ok' : outcome);
}

export async function takeOverAction(input: {
  draftId: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z.object({ draftId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const outcome = await takeOverDraft(db, {
    organizationId,
    draftId: parsed.data.draftId,
    takenById: userId,
  });
  refresh();
  return actionOk(outcome === 'taken' ? 'ok' : outcome);
}

/**
 * The person's send of Ami's draft under Draft only: the draft goes
 * out under the person's name — never Ami's — through the same pending-send
 * undo window. The outcome union is the approve path's, so the card's
 * notices (the over-cap refund, the conflict) read unchanged.
 */
export async function sendDraftAsPersonAction(input: {
  draftId: string;
  refundApproved: boolean;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z
    .object({ draftId: ConversationId, refundApproved: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const outcome = await sendDraftAsPerson(db, {
    organizationId,
    draftId: parsed.data.draftId,
    senderId: userId,
    refundApproved: parsed.data.refundApproved,
  });
  refresh();
  return actionOk(outcome === 'pending' ? 'ok' : outcome);
}

export async function retryDraftAction(input: {
  draftId: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z.object({ draftId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId } = await writableContext();
  const outcome = await retryFailedDraft(db, {
    organizationId,
    draftId: parsed.data.draftId,
    now: new Date(),
  });
  refresh();
  return actionOk(outcome === 'pending' ? 'ok' : outcome);
}

/** The composer's send (W-27): the person's reply waits out the same undo window. */
export async function sendReplyAction(input: {
  conversationId: string;
  body: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z
    .object({ conversationId: ConversationId, body: z.string().min(1).max(20_000) })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await writableContext();
  const created = await sendComposerReply(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    body: parsed.data.body,
    senderId: userId,
  });
  refresh();
  return actionOk(created ? 'ok' : 'not_found');
}

/**
 * Ask Ami for a starting point (W-25): a draft when the autonomy allows it.
 * W-37: only a real draft counts as success — a skipped call (the hole
 * pauses Ami) or a model-down call returns a refused outcome, which the
 * reply bar shows as visible feedback instead of doing nothing.
 * W-44: the model is built per workspace, with the gateway credentials and
 * the pigeonholes' current descriptions — the bare factory cannot sort in
 * production, which is what turned every ask into "That can't be done now".
 * The error path stays honest (W-44's checker note): a model outage is its
 * own outcome, never dressed up as "That can't be done now".
 */
export async function askAmiAction(input: {
  conversationId: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await answerConversation(db, await amiModelForWorkspace(db, organizationId), {
    organizationId,
    conversationId: parsed.data.conversationId,
    // A-10: ask mode — the draft fills the composer and waits for the
    // person, whatever the hole's autonomy. Only the arrival pipeline
    // may send alone.
    mode: 'ask',
  });
  refresh();
  return actionOk(askAmiOutcome(result));
}

/**
 * Loop a teammate in (W-38): records the act on the conversation with the
 * acting person; nobody is emailed. The teammate is Ami's suggestion from
 * the handoff note — the server reads it from the row, never the client.
 */
export async function loopInTeammateAction(input: {
  conversationId: string;
}): Promise<ActionResult<AnswerActionOutcome>> {
  const parsed = z.object({ conversationId: ConversationId }).safeParse(input);
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const handoff = await getHandoffForConversation(db, organizationId, parsed.data.conversationId);
  if (!handoff?.suggestedUserId) {
    return actionOk('not_found');
  }
  const outcome = await loopInTeammate(db, {
    organizationId,
    conversationId: parsed.data.conversationId,
    loopedInUserId: handoff.suggestedUserId,
    actorUserId: userId,
  });
  refresh();
  return actionOk(outcome === 'not_found' ? outcome : 'ok');
}

/**
 * Erase a customer and every conversation they had with the workspace
 * (issue #332): owner-only, gated by the typed name the server checks
 * against the row. The refusal words are the dialog's own mismatch
 * sentence, so a hand-forged request gets the same words the screen
 * would have shown. The security event rides the delete's transaction
 * (issue #331); nothing is recorded for a refusal.
 */
export async function eraseCustomerAction(input: {
  customerId: string;
  typedName: string;
}): Promise<ActionResult<{ conversationsErased: number }>> {
  const parsed = z
    .object({ customerId: ConversationId, typedName: z.string().max(200) })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();

  const { db, organizationId, userId } = await requireOwnerContext();
  const result = await eraseCustomer(db, {
    organizationId,
    customerId: parsed.data.customerId,
    typedName: parsed.data.typedName,
    actorUserId: userId,
  });
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.code === 'name_mismatch'
          ? ERASE_CUSTOMER_MISMATCH
          : 'This customer is no longer in the workspace.',
    };
  }
  refresh();
  return actionOk({ conversationsErased: result.conversationsErased });
}
