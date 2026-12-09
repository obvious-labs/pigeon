/**
 * Maker delivery for feedback notes (change order, woc_feedbackDeliv1): a
 * saved note is also delivered to the people who make Pigeon — one GitHub
 * issue on obvious-labs/pigeon and one post to the #feedback-bugs Slack
 * channel. The note is saved first; delivery runs afterwards (the edge's
 * `after()`) and can never fail the submission or lose the note.
 */
import { createFeedbackDelivery } from '@/integrations/feedback-delivery';
import { feedbackIssueTitle } from '@/integrations/feedback-delivery/message';
import { reportFeedbackDeliveryFailure } from '@/integrations/feedback-delivery/report';
import { resolveAdapterMode } from '@/integrations/modes';
import { getEnv } from '@/env';

import {
  claimFeedbackDelivery,
  organizationNameById,
  recordFeedbackDeliveryError,
  recordFeedbackIssue,
  recordFeedbackSlackPost,
} from '@/data-access/feedback';
import type { FeedbackNoteRow } from '@/data-access/feedback';
import type { AnyDb } from '@/data-access/types';
import type {
  FeedbackDelivery,
  FeedbackDeliveryNote,
} from '@/integrations/feedback-delivery/types';

/** The delivery payload built from a saved note row and its workspace. */
function toDeliveryNote(note: FeedbackNoteRow, workspaceName: string): FeedbackDeliveryNote {
  return {
    noteId: note.id,
    title: feedbackIssueTitle(note.body, workspaceName),
    body: note.body,
    authorName: note.authorName,
    workspaceName,
    createdAt: note.createdAt,
  };
}

/**
 * Deliver one saved note. Never throws and never retries: the first step is
 * a one-time claim on the note row, so a re-invocation is a no-op and can
 * never create a duplicate issue; each half's failure is recorded on the
 * note and reported, and the other half still runs.
 */
export async function deliverTeamNote(
  db: AnyDb,
  note: FeedbackNoteRow,
  delivery?: FeedbackDelivery,
): Promise<void> {
  try {
    const adapter = delivery ?? createFeedbackDelivery(resolveAdapterMode(getEnv()));
    const claimed = await claimFeedbackDelivery(db, note.id);
    if (!claimed) return; // already attempted — a duplicate delivery is impossible

    const workspaceName = (await organizationNameById(db, note.organizationId)) ?? 'unknown';
    const payload = toDeliveryNote(note, workspaceName);

    try {
      const issueResult = await adapter.createFeedbackIssue(payload);
      if (issueResult.ok) {
        await recordFeedbackIssue(db, note.id, issueResult.issueUrl);
      } else if (issueResult.skipped) {
        console.log(
          `[feedback-delivery] GitHub issue skipped for note ${note.id}: ${issueResult.reason}`,
        );
      } else {
        await recordFeedbackDeliveryError(db, note.id, `github: ${issueResult.reason}`);
        reportFeedbackDeliveryFailure('github', note.id, issueResult.reason);
      }
    } catch (error) {
      await recordFeedbackDeliveryError(db, note.id, `github: ${String(error)}`);
      reportFeedbackDeliveryFailure('github', note.id, error);
    }

    try {
      const slackResult = await adapter.postFeedbackSlackMessage(payload);
      if (slackResult.ok) {
        await recordFeedbackSlackPost(db, note.id, new Date());
      } else if (slackResult.skipped) {
        console.log(
          `[feedback-delivery] Slack post skipped for note ${note.id}: ${slackResult.reason}`,
        );
      } else {
        await recordFeedbackDeliveryError(db, note.id, `slack: ${slackResult.reason}`);
        reportFeedbackDeliveryFailure('slack', note.id, slackResult.reason);
      }
    } catch (error) {
      await recordFeedbackDeliveryError(db, note.id, `slack: ${String(error)}`);
      reportFeedbackDeliveryFailure('slack', note.id, error);
    }
  } catch (error) {
    // The claim or workspace lookup failed; the note is saved either way.
    reportFeedbackDeliveryFailure('delivery', note.id, error);
  }
}
