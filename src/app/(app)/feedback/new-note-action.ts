'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { EMPTY_NOTE_ERROR } from '@/core/feedback/copy';
import { createTeamNote, type SendNoteOutcome } from '@/core/feedback/feedback';
import { deliverTeamNote } from '@/core/feedback/delivery';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';

/**
 * The "Send note" server action (W-82): the app edge for one note. The
 * session names the writer and their workspace; an empty note is refused
 * with the field error (Q-4) rather than failing.
 *
 * After the note is saved and the outcome is on its way, the maker delivery
 * (woc_feedbackDeliv1) runs in `after()` — decision 0007's serverless
 * primitive — so a delivery failure can never break or slow the submission.
 */
export async function createFeedbackNoteAction(body: string): Promise<SendNoteOutcome> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const result = await createTeamNote(db, {
    organizationId,
    authorId: userId,
    body,
  });
  if (!result.ok) {
    return { ok: false, reason: 'empty', message: EMPTY_NOTE_ERROR };
  }
  revalidatePath('/feedback');
  after(() => deliverTeamNote(db, result.note));
  return { ok: true };
}
