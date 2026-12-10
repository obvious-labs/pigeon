import type { Metadata } from 'next';
import type { ChipTone } from '@design/components/Chip';
import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { EmptyState } from '@design/components/EmptyState';

import { requireWorkspaceContext } from '@/auth/workspace';
import { createFeedbackNoteAction } from './new-note-action';
import { NOTE_ISSUE_LINK_LABEL } from '@/core/feedback/copy';
import {
  listTeamNotes,
  type FeedbackStatus,
  type FeedbackNoteView,
} from '@/core/feedback/feedback';
import { NewNoteDialog } from '@/features/feedback/NewNoteDialog';
import { FeedbackRefresher } from '@/features/feedback/FeedbackRefresher';
import { formatWhen } from '@/core/feedback/when';

export const metadata: Metadata = { title: 'Feedback' };

/**
 * The Feedback page (track 10, W-81): the team's notes to the people who
 * make Pigeon, newest first, each with its writer, when it was written,
 * and the makers' status. Updated by itself (W-81); teammates send notes
 * here (W-82) but only the Pigeon makers change a status, so nothing on
 * this page updates one.
 */

/** The prototype's chip tints per status. */
const STATUS_TONES: Record<FeedbackStatus, ChipTone> = {
  received: 'neutral',
  planned: 'violet',
  fixed: 'green',
};

function NoteCard({ note, now }: { note: FeedbackNoteView; now: Date }) {
  return (
    <Card>
      <p className="fb-note-body">{note.body}</p>
      <div className="fb-note-chips">
        <span className="fb-note-meta">
          {note.authorName ?? 'A teammate'}, {formatWhen(note.createdAt, now)}
        </span>
        <Chip tone={STATUS_TONES[note.status]}>{note.statusLabel}</Chip>
        {/* CK-14: once delivery landed, the note links to the makers'
            GitHub issue, where its later status is visible; a delivery
            failure leaves no link and never broke the submission. */}
        {note.issueUrl ? (
          <a className="fb-note-issue" href={note.issueUrl}>
            {NOTE_ISSUE_LINK_LABEL}
          </a>
        ) : null}
      </div>
    </Card>
  );
}

export default async function FeedbackPage() {
  const { db, organizationId } = await requireWorkspaceContext();
  const notes = await listTeamNotes(db, organizationId);
  const now = new Date();

  return (
    // The app shell owns the page's one main landmark (CK-11); this is a
    // plain region, not a second main inside it.
    <section className="fb-page" aria-label="Feedback">
      <FeedbackRefresher />
      <header className="fb-head">
        <h1 className="fb-page-title">Feedback</h1>
        <p className="fb-note-meta">Checked a moment ago. It updates by itself.</p>
      </header>
      <div className="fb-actions">
        <NewNoteDialog sendNote={createFeedbackNoteAction} />
      </div>
      {notes.length === 0 ? (
        <EmptyState title="No feedback yet." role="status">
          Say what should be different and it shows up here.
        </EmptyState>
      ) : (
        <div className="fb-rows">
          {notes.map((note) => (
            <NoteCard key={note.id} note={note} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}
