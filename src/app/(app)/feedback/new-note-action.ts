'use server';

import { requireAuthSession } from '@/auth/session';
import { EMPTY_NOTE_ERROR } from '@/core/feedback/copy';
import { createTeamNote, type SendNoteOutcome } from '@/core/feedback/feedback';
import { organizationIdForMemberUser } from '@/data-access/feedback';
import { getDb } from '@/db';
import { revalidatePath } from 'next/cache';

/**
 * The "Send note" server action (W-82): the app edge for one note. The
 * session names the writer and their workspace; an empty note is refused
 * with the field error (Q-4) rather than failing.
 */
export async function createFeedbackNoteAction(body: string): Promise<SendNoteOutcome> {
  const { user } = await requireAuthSession();
  const organizationId = await organizationIdForMemberUser(getDb(), user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  const result = await createTeamNote(getDb(), {
    organizationId,
    authorId: user.id,
    body,
  });
  if (!result.ok) {
    return { ok: false, reason: 'empty', message: EMPTY_NOTE_ERROR };
  }
  revalidatePath('/feedback');
  return { ok: true };
}
