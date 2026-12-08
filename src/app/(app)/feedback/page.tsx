import type { ChipTone } from '../../../../design/system/components/Chip';
import { Card } from '../../../../design/system/components/Card';
import { Chip } from '../../../../design/system/components/Chip';
import { EmptyState } from '../../../../design/system/components/EmptyState';
import { requireAuthSession } from '@/auth/session';
import { createFeedbackNoteAction } from './new-note-action';
import {
  listTeamNotes,
  type FeedbackStatus,
  type FeedbackNoteView,
} from '@/core/feedback/feedback';
import { organizationIdForMemberUser } from '@/data-access/feedback';
import { getDb } from '@/db';
import { NewNoteDialog } from '@/features/feedback/NewNoteDialog';
import { FeedbackRefresher } from '@/features/feedback/FeedbackRefresher';
import { formatWhen } from '@/core/feedback/when';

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
      </div>
    </Card>
  );
}

export default async function FeedbackPage() {
  const { user } = await requireAuthSession();
  const organizationId = await organizationIdForMemberUser(getDb(), user.id);
  const notes = organizationId ? await listTeamNotes(getDb(), organizationId) : [];
  const now = new Date();

  return (
    <main className="fb-page">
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
    </main>
  );
}
