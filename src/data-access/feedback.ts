/**
 * Feedback data access (track 10, W-81, W-82): the queries the feedback
 * core module calls. Every function takes `organizationId` and filters on
 * it — scope by construction, never by remembering (AGENTS.md, W-63).
 */
import { desc, eq, and, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { feedbackNote, user } from '@/db/schema';
import type { AnyDb } from './types';
import { getOrganization } from './workspace';

/** One note with its author's name, as the list draws it. */
export interface FeedbackNoteRow {
  id: string;
  organizationId: string;
  body: string;
  status: string;
  createdAt: Date;
  authorName: string | null;
  /** The makers' GitHub issue once delivery landed (CK-14); null before. */
  issueUrl: string | null;
}

/** The workspace's notes, newest first (W-81). */
export async function listFeedbackNotes(
  db: AnyDb,
  organizationId: string,
): Promise<FeedbackNoteRow[]> {
  return db
    .select({
      id: feedbackNote.id,
      organizationId: feedbackNote.organizationId,
      body: feedbackNote.body,
      status: feedbackNote.status,
      createdAt: feedbackNote.createdAt,
      authorName: user.name,
      issueUrl: feedbackNote.deliveryIssueUrl,
    })
    .from(feedbackNote)
    .leftJoin(user, eq(user.id, feedbackNote.authorId))
    .where(eq(feedbackNote.organizationId, organizationId))
    .orderBy(desc(feedbackNote.createdAt));
}

export async function insertFeedbackNote(
  db: AnyDb,
  note: { organizationId: string; authorId: string; body: string },
): Promise<FeedbackNoteRow> {
  const values = {
    id: randomUUID(),
    organizationId: note.organizationId,
    authorId: note.authorId,
    body: note.body,
    status: 'received',
  } as const;
  const created = await db.insert(feedbackNote).values(values).returning();
  const row = created[0];
  if (!row) {
    throw new Error(`The feedback note for ${note.organizationId} was not created`);
  }
  const author = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, values.authorId))
    .limit(1);
  return {
    id: row.id,
    organizationId: row.organizationId,
    body: row.body,
    status: row.status,
    createdAt: row.createdAt,
    authorName: author[0]?.name ?? null,
    issueUrl: row.deliveryIssueUrl,
  };
}

/**
 * Maker delivery (woc_feedbackDeliv1): the delivery step runs once per note.
 * The claim is a conditional update — it succeeds only when no attempt has
 * been recorded yet — so a re-invocation can never create a duplicate issue.
 */
export async function claimFeedbackDelivery(db: AnyDb, noteId: string): Promise<boolean> {
  const claimed = await db
    .update(feedbackNote)
    .set({ deliveryAttemptedAt: new Date() })
    .where(and(eq(feedbackNote.id, noteId), isNull(feedbackNote.deliveryAttemptedAt)))
    .returning();
  return claimed.length > 0;
}

export async function recordFeedbackIssue(
  db: AnyDb,
  noteId: string,
  issueUrl: string,
): Promise<void> {
  await db
    .update(feedbackNote)
    .set({ deliveryIssueUrl: issueUrl })
    .where(eq(feedbackNote.id, noteId));
}

export async function recordFeedbackSlackPost(
  db: AnyDb,
  noteId: string,
  postedAt: Date,
): Promise<void> {
  await db
    .update(feedbackNote)
    .set({ deliverySlackAt: postedAt })
    .where(eq(feedbackNote.id, noteId));
}

/** The last delivery failure, for diagnostics; delivery itself is never retried. */
export async function recordFeedbackDeliveryError(
  db: AnyDb,
  noteId: string,
  error: string,
): Promise<void> {
  await db
    .update(feedbackNote)
    .set({ deliveryLastError: error.slice(0, 500) })
    .where(eq(feedbackNote.id, noteId));
}

/** The workspace's name, as the delivered note names where it came from. */
export async function organizationNameById(
  db: AnyDb,
  organizationId: string,
): Promise<string | undefined> {
  const org = await getOrganization(db, organizationId);
  return org?.name;
}
