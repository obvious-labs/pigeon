import type { FeedbackDeliveryNote } from './types';

/**
 * The words the delivery carries, kept pure so the doubles, the tests and
 * both adapters compose the exact same content.
 */

/** The GitHub repo the makers' issues land on (change order, woc_feedbackDeliv1). */
export const FEEDBACK_ISSUE_REPO = 'obvious-labs/pigeon';

/** Issue titles are cut off in every list view; 80 characters reads well everywhere. */
const MAX_TITLE_LENGTH = 80;

/**
 * Cut at a word boundary, with no ellipsis: the old title ended in "…" and
 * hid what the note was about (CK-14).
 */
function firstWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

/**
 * The issue title is a short summary (CK-14): who it is from, then the
 * note's first sentence. A first sentence that will not fit gives way at a
 * word boundary — it never ends in an ellipsis.
 */
export function feedbackIssueTitle(body: string, workspaceName: string): string {
  const lead = `Feedback from ${workspaceName}: `;
  const firstLine = body.split('\n', 1)[0]?.trim() ?? '';
  const firstSentence = firstLine.split(/(?<=[.!?])\s/, 1)[0] ?? firstLine;
  return `${lead}${firstWords(firstSentence, MAX_TITLE_LENGTH - lead.length)}`;
}

/** The note's local save time, as the makers read it in the issue or on Slack. */
export function feedbackTimestamp(createdAt: Date): string {
  const time = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(createdAt);
  return `${time} UTC`;
}

/** Who wrote it, or the honest fallback when the author row is gone. */
export function feedbackAuthorName(authorName: string | null): string {
  return authorName ?? 'A teammate';
}

/** The GitHub issue body: the full note, who and where, and the dedupe marker. */
export function feedbackIssueBody(note: FeedbackDeliveryNote): string {
  const author = feedbackAuthorName(note.authorName);
  return [
    note.body,
    '',
    `— ${author} in the ${note.workspaceName} workspace, ${feedbackTimestamp(note.createdAt)}`,
    'Sent from the Feedback screen in Pigeon.',
    '',
    `<!-- feedback-note:${note.noteId} -->`,
  ].join('\n');
}

/** The Slack post: the same content, shaped for a channel message. */
export function feedbackSlackText(note: FeedbackDeliveryNote): string {
  const author = feedbackAuthorName(note.authorName);
  return [
    `New feedback note: ${note.title}`,
    '',
    note.body,
    '',
    `— ${author} in the ${note.workspaceName} workspace, ${feedbackTimestamp(note.createdAt)} · from the Feedback screen`,
  ].join('\n');
}
