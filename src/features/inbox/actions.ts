'use server';

/**
 * The inbox's server actions (W-17, W-18): snooze, done, reopen and move.
 * Each resolves the signed-in person's workspace server-side — the client
 * never supplies an organization id — and lets core do the work; the
 * data-access layer writes the activity log line. Next.js refreshes the
 * route after a server action, so the counts and rows follow without a
 * reload (W-20's other half).
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import {
  approveDraftForSend,
  editDraftBody,
  retryFailedDraft,
  sendComposerReply,
  takeOverDraft,
  undoDraftWithinWindow,
} from '@/core/ami/send';
import { answerConversation, askAmiOutcome } from '@/core/ami/answer';
import { amiModelForWorkspace } from '@/core/ami/connectors';
import {
  assign,
  move,
  markDone,
  reopen,
  queueAddressForConversation,
  snooze,
  loopInTeammate,
} from '@/core/conversations/actions';
import { snoozeChoice } from '@/core/conversations/snooze';
import { getHandoffForConversation } from '@/core/inbox/data';
import { requireWritableSeat, requireWorkspaceContext } from '@/auth/workspace';

/**
 * The seat lockout's edge (W-71, OD10-01): every reply action checks the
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
 * (another workspace's, or deleted): the revalidation above has already
 * refreshed the screen, and inventing an address would 404 anyway.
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

export async function snoozeConversationAction(input: {
  conversationId: string;
  choice: string;
}): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const picked = snoozeChoice(input.choice, new Date());
  if (!picked) {
    throw new Error(`unknown snooze choice "${input.choice}"`);
  }
  await snooze(db, {
    organizationId,
    conversationId: input.conversationId,
    until: picked.until,
    userId,
  });
  revalidatePath('/inbox');
  await redirectAfterAction(db, organizationId, input.conversationId);
}

export async function markDoneAction(input: { conversationId: string }): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await markDone(db, { organizationId, conversationId: input.conversationId, userId });
  revalidatePath('/inbox');
  await redirectAfterAction(db, organizationId, input.conversationId);
}

export async function reopenConversationAction(input: { conversationId: string }): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await reopen(db, { organizationId, conversationId: input.conversationId, userId });
  revalidatePath('/inbox');
  await redirectAfterAction(db, organizationId, input.conversationId);
}

export async function assignConversationAction(input: {
  conversationId: string;
  assignedToId: string;
}): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await assign(db, {
    organizationId,
    conversationId: input.conversationId,
    assignedToId: input.assignedToId,
    userId,
  });
  revalidatePath('/inbox');
  await redirectAfterAction(db, organizationId, input.conversationId);
}

export async function moveConversationAction(input: {
  conversationId: string;
  pigeonholeId: string;
}): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await move(db, {
    organizationId,
    conversationId: input.conversationId,
    pigeonholeId: input.pigeonholeId,
    userId,
  });
  revalidatePath('/inbox');
  // The conversation now lives in another hole; follow it to that queue's
  // address (CK-1: the same current-address rule every action follows).
  // The slug comes from the workspace's own pigeonholes, which the server
  // re-reads rather than trusting the client's spelling.
  await redirectAfterAction(db, organizationId, input.conversationId);
}

/**
 * The answer-work actions (T4, W-23..W-27, W-31): approve, edit, take over,
 * undo, retry, the composer send and Ask Ami. Each resolves the workspace
 * server-side and hands the outcome back, so the client's state card can
 * show the drawn conflict and too-late states instead of guessing.
 */
export type AnswerActionOutcome = 'ok' | 'not_found' | 'cant_be_done' | 'too_late' | 'model_down';

export async function approveDraftAction(input: {
  draftId: string;
  refundApproved: boolean;
}): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await writableContext();
  const outcome = await approveDraftForSend(db, {
    organizationId,
    draftId: input.draftId,
    approvedById: userId,
    refundApproved: input.refundApproved,
  });
  revalidatePath('/inbox');
  return outcome === 'pending' ? 'ok' : outcome;
}

export async function undoDraftAction(input: { draftId: string }): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await writableContext();
  const outcome = await undoDraftWithinWindow(db, {
    organizationId,
    draftId: input.draftId,
    undoneById: userId,
  });
  revalidatePath('/inbox');
  return outcome === 'undone' ? 'ok' : outcome;
}

export async function editDraftAction(input: {
  draftId: string;
  body: string;
}): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await writableContext();
  const outcome = await editDraftBody(db, {
    organizationId,
    draftId: input.draftId,
    body: input.body,
    editedById: userId,
  });
  revalidatePath('/inbox');
  return outcome === 'edited' ? 'ok' : outcome;
}

export async function takeOverAction(input: { draftId: string }): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await writableContext();
  const outcome = await takeOverDraft(db, {
    organizationId,
    draftId: input.draftId,
    takenById: userId,
  });
  revalidatePath('/inbox');
  return outcome === 'taken' ? 'ok' : outcome;
}

export async function retryDraftAction(input: { draftId: string }): Promise<AnswerActionOutcome> {
  const { db, organizationId } = await writableContext();
  const outcome = await retryFailedDraft(db, {
    organizationId,
    draftId: input.draftId,
    now: new Date(),
  });
  revalidatePath('/inbox');
  return outcome === 'pending' ? 'ok' : outcome;
}

/** The composer's send (W-27): the person's reply waits out the same undo window. */
export async function sendReplyAction(input: {
  conversationId: string;
  body: string;
}): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await writableContext();
  const created = await sendComposerReply(db, {
    organizationId,
    conversationId: input.conversationId,
    body: input.body,
    senderId: userId,
  });
  revalidatePath('/inbox');
  return created ? 'ok' : 'not_found';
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
}): Promise<AnswerActionOutcome> {
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await answerConversation(db, await amiModelForWorkspace(db, organizationId), {
    organizationId,
    conversationId: input.conversationId,
    // A-10: ask mode — the draft fills the composer and waits for the
    // person, whatever the hole's autonomy. Only the arrival pipeline
    // may send alone.
    mode: 'ask',
  });
  revalidatePath('/inbox');
  return askAmiOutcome(result);
}

/**
 * Loop a teammate in (W-38): records the act on the conversation with the
 * acting person; nobody is emailed. The teammate is Ami's suggestion from
 * the handoff note — the server reads it from the row, never the client.
 */
export async function loopInTeammateAction(input: {
  conversationId: string;
}): Promise<AnswerActionOutcome> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const handoff = await getHandoffForConversation(db, organizationId, input.conversationId);
  if (!handoff?.suggestedUserId) {
    return 'not_found';
  }
  const outcome = await loopInTeammate(db, {
    organizationId,
    conversationId: input.conversationId,
    loopedInUserId: handoff.suggestedUserId,
    actorUserId: userId,
  });
  revalidatePath('/inbox');
  return outcome === 'not_found' ? outcome : 'ok';
}
