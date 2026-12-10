/**
 * The feedback delivery intents (change order, woc_feedbackDeliv1): when a
 * teammate sends a feedback note, Pigeon also delivers it to the people who
 * make Pigeon — one GitHub issue on the repo FEEDBACK_ISSUE_REPO names and
 * one post to the #feedback-bugs Slack channel. Delivery is best-effort: a
 * failure never loses the note or breaks submitting it.
 */

/** What one saved note carries to both destinations. */
export interface FeedbackDeliveryNote {
  /** The note's id — the dedupe marker the GitHub issue body carries. */
  noteId: string;
  /** The issue title and Slack headline: a short summary (CK-14). */
  title: string;
  /** The full note text. */
  body: string;
  authorName: string | null;
  workspaceName: string;
  /** When the teammate saved the note. */
  createdAt: Date;
}

export type FeedbackIssueResult =
  | { ok: true; issueUrl: string }
  | {
      ok: false;
      reason: string;
      /** A skipped step is expected (no credentials), not a failure. */ skipped?: boolean;
    };

export type FeedbackSlackResult = { ok: true } | { ok: false; reason: string; skipped?: boolean };

/**
 * The delivery seam the core feedback module calls after a note is saved.
 * Implementations never throw on a provider failure — they return a failed
 * result and the core layer records and reports it.
 */
export interface FeedbackDelivery {
  createFeedbackIssue(note: FeedbackDeliveryNote): Promise<FeedbackIssueResult>;
  postFeedbackSlackMessage(note: FeedbackDeliveryNote): Promise<FeedbackSlackResult>;
}
