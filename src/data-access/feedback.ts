/**
 * Feedback data access (track 10, W-81, W-82): the queries the feedback
 * core module calls. Every function takes `organizationId` and filters on
 * it — scope by construction, never by remembering (AGENTS.md, W-63).
 */
import { desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { feedbackNote, member, user } from '@/db/schema';
import type { AnyDb } from './types';

/** One note with its author's name, as the list draws it. */
export interface FeedbackNoteRow {
  id: string;
  body: string;
  status: string;
  createdAt: Date;
  authorName: string | null;
}

/** The workspace's notes, newest first (W-81). */
export async function listFeedbackNotes(
  db: AnyDb,
  organizationId: string,
): Promise<FeedbackNoteRow[]> {
  return db
    .select({
      id: feedbackNote.id,
      body: feedbackNote.body,
      status: feedbackNote.status,
      createdAt: feedbackNote.createdAt,
      authorName: user.name,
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
    body: row.body,
    status: row.status,
    createdAt: row.createdAt,
    authorName: author[0]?.name ?? null,
  };
}

/**
 * The workspace a signed-in user belongs to. v1 gives every user exactly
 * one member row (the workspace is made with them, W-5); a user with none
 * has no workspace yet, so the page renders an empty list rather than
 * guessing an organization.
 */
export async function organizationIdForMemberUser(
  db: AnyDb,
  userId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .limit(1);
  return rows[0]?.organizationId;
}
