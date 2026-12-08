/**
 * The feedback domain (track 10, W-81, W-82): the team's notes to the
 * people who make Pigeon. Teammates write notes and see each other's;
 * a note's status is changed only by the Pigeon makers, so this module
 * reads and creates notes but never updates them.
 */
import { z } from 'zod';

import { EMPTY_NOTE_ERROR } from './copy';
import { insertFeedbackNote, listFeedbackNotes } from '@/data-access/feedback';
import type { FeedbackNoteRow } from '@/data-access/feedback';
import type { AnyDb } from '@/data-access/types';

/** The three statuses the flock prototype draws (W-81). */
const FEEDBACK_STATUSES = ['received', 'planned', 'fixed'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** The on-screen words for each status, exactly as the prototype writes them. */
const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  received: 'Received',
  planned: 'Planned',
  fixed: 'Fixed',
};

/** Read a stored status defensively: unknown values render as Received. */
function asFeedbackStatus(status: string): FeedbackStatus {
  return (FEEDBACK_STATUSES as readonly string[]).includes(status)
    ? (status as FeedbackStatus)
    : 'received';
}

/**
 * What the "Send note" action answers: ok, or the refusal with its field
 * error (Q-4). Serializable, so the app edge's server action can return it
 * to the client dialog directly.
 */
export type SendNoteOutcome = { ok: true } | { ok: false; reason: 'empty'; message: string };

/** The empty note is a refusal, not a crash: the dialog shows the field error. */
export type CreateNoteResult = { ok: true; note: FeedbackNoteRow } | { ok: false; reason: 'empty' };

/** The note body at the edge: trimmed, and refused when it carries no words. */
const NewNoteBody = z.string().trim().min(1, EMPTY_NOTE_ERROR);

export async function createTeamNote(
  db: AnyDb,
  input: { organizationId: string; authorId: string; body: unknown },
): Promise<CreateNoteResult> {
  const parsed = NewNoteBody.safeParse(input.body);
  if (!parsed.success) {
    return { ok: false, reason: 'empty' };
  }
  const note = await insertFeedbackNote(db, {
    organizationId: input.organizationId,
    authorId: input.authorId,
    body: parsed.data,
  });
  return { ok: true, note };
}

/** The workspace's notes, newest first, with the words the screen shows (W-81). */
export interface FeedbackNoteView {
  id: string;
  body: string;
  status: FeedbackStatus;
  statusLabel: string;
  authorName: string | null;
  createdAt: Date;
}

export async function listTeamNotes(
  db: AnyDb,
  organizationId: string,
): Promise<FeedbackNoteView[]> {
  const rows = await listFeedbackNotes(db, organizationId);
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    status: asFeedbackStatus(row.status),
    statusLabel: FEEDBACK_STATUS_LABELS[asFeedbackStatus(row.status)],
    authorName: row.authorName,
    createdAt: row.createdAt,
  }));
}
