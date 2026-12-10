import { getEnv } from '@/env';
import { createFeedbackDeliveryDouble } from '@/emulated/feedback-delivery-double';

import { createGithubFeedbackIssueCreator } from './github';
import { createSlackFeedbackPoster } from './slack';
import type {
  FeedbackDelivery,
  FeedbackDeliveryNote,
  FeedbackIssueResult,
  FeedbackSlackResult,
} from './types';

/**
 * Mode dispatch (decision 0008) for the feedback delivery. Emulated is the
 * default everywhere but a deployed environment, and it is a hand-written
 * double: no emulator exists for GitHub or Slack. Preview (development keys)
 * and production run the real adapters.
 */
export function createFeedbackDelivery(
  mode: 'emulated' | 'development' | 'production',
  emulated?: FeedbackDelivery,
): FeedbackDelivery {
  if (mode === 'emulated') return emulated ?? createFeedbackDeliveryDouble();
  return createRealFeedbackDelivery({
    githubAppId: getEnv().githubAppId,
    githubPrivateKey: getEnv().githubPrivateKey,
    githubIssueRepo: getEnv().feedbackIssueRepo,
    slackWebhookUrl: getEnv().slackFeedbackWebhookUrl,
  });
}

export interface RealFeedbackDeliveryOptions {
  githubAppId?: string;
  githubPrivateKey?: string;
  /** The `owner/repo` feedback issues land on (FEEDBACK_ISSUE_REPO). */
  githubIssueRepo?: string;
  slackWebhookUrl?: string;
}

/**
 * The real pair: the GitHub App issue creator and the #feedback-bugs webhook
 * poster. Each half is independent — a Slack failure never stops the issue,
 * and the other way round. Both halves never throw; they return failed or
 * skipped results for the core layer to record and report.
 */
export function createRealFeedbackDelivery(options: RealFeedbackDeliveryOptions): FeedbackDelivery {
  const createIssue = createGithubFeedbackIssueCreator({
    appId: options.githubAppId,
    privateKey: options.githubPrivateKey,
    repo: options.githubIssueRepo,
  });
  const postMessage = createSlackFeedbackPoster({ webhookUrl: options.slackWebhookUrl });

  return {
    async createFeedbackIssue(note: FeedbackDeliveryNote): Promise<FeedbackIssueResult> {
      return createIssue(note);
    },
    async postFeedbackSlackMessage(note: FeedbackDeliveryNote): Promise<FeedbackSlackResult> {
      return postMessage(note);
    },
  };
}
