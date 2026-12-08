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

import { requireAuthSession } from '@/auth/session';
import { move, markDone, reopen, snooze } from '@/core/conversations/actions';
import { snoozeChoice } from '@/core/conversations/snooze';
import { getPigeonholeById } from '@/data-access/inbox';
import { getDb } from '@/db';
import { resolveWorkspaceId } from '@/core/workspace';

async function actionContext() {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  return { db, organizationId, userId: session.user.id };
}

export async function snoozeConversationAction(input: {
  conversationId: string;
  choice: string;
}): Promise<void> {
  const { db, organizationId, userId } = await actionContext();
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
}

export async function markDoneAction(input: { conversationId: string }): Promise<void> {
  const { db, organizationId, userId } = await actionContext();
  await markDone(db, { organizationId, conversationId: input.conversationId, userId });
  revalidatePath('/inbox');
}

export async function reopenConversationAction(input: { conversationId: string }): Promise<void> {
  const { db, organizationId, userId } = await actionContext();
  await reopen(db, { organizationId, conversationId: input.conversationId, userId });
  revalidatePath('/inbox');
}

export async function moveConversationAction(input: {
  conversationId: string;
  pigeonholeId: string;
}): Promise<void> {
  const { db, organizationId, userId } = await actionContext();
  await move(db, {
    organizationId,
    conversationId: input.conversationId,
    pigeonholeId: input.pigeonholeId,
    userId,
  });
  revalidatePath('/inbox');
  // The conversation now lives in another hole; follow it to that queue's
  // address. The slug comes from the workspace's own pigeonholes, which the
  // server re-reads rather than trusting the client's spelling.
  const hole = await getPigeonholeById(db, organizationId, input.pigeonholeId);
  if (hole) {
    redirect(`/inbox/${hole.nameKey}/${input.conversationId}`);
  }
}
