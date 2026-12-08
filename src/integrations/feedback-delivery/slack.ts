import { feedbackSlackText } from './message';
import type { FeedbackDeliveryNote, FeedbackSlackResult } from './types';

/**
 * The real Slack half of the feedback delivery: the note posted to
 * #feedback-bugs over a plain incoming webhook (woc_feedbackDeliv1) — the
 * same pattern as the sign-up alert (OD-3). The webhook URL arrives from
 * SLACK_FEEDBACK_WEBHOOK_URL; without it the post is skipped and logged,
 * which is fine in development and CI.
 */

export interface SlackFeedbackPosterOptions {
  webhookUrl?: string;
  /** Injectable transport, for tests. */
  post?: (url: string, body: string) => Promise<void>;
}

async function postJson(url: string, body: string): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
  if (!response.ok) {
    throw new Error(`The Slack incoming webhook responded ${response.status}`);
  }
}

export function createSlackFeedbackPoster(
  options: SlackFeedbackPosterOptions = {},
): (note: FeedbackDeliveryNote) => Promise<FeedbackSlackResult> {
  const { webhookUrl, post = postJson } = options;

  return async (note: FeedbackDeliveryNote): Promise<FeedbackSlackResult> => {
    if (webhookUrl === undefined || webhookUrl === '') {
      // No webhook in this environment: the post is skipped, not failed.
      console.log(
        '[feedback-delivery] SLACK_FEEDBACK_WEBHOOK_URL is unset; the Slack post was skipped.',
      );
      return { ok: false, reason: 'The Slack feedback webhook is not configured.', skipped: true };
    }
    try {
      await post(webhookUrl, JSON.stringify({ text: feedbackSlackText(note) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: `The Slack post failed: ${String(error)}` };
    }
  };
}
