import { createFaultGate, type FaultSwitches } from './fault-gate';
import { feedbackIssueBody, feedbackSlackText } from '@/integrations/feedback-delivery/message';
import type {
  FeedbackDelivery,
  FeedbackDeliveryNote,
  FeedbackIssueResult,
  FeedbackSlackResult,
} from '@/integrations/feedback-delivery/types';

/**
 * The scripted double for the feedback delivery (woc_feedbackDeliv1): there
 * is no emulator for GitHub or Slack, so CI and development run this —
 * one hand-written fake that records every accepted issue create and Slack
 * post and shares the fault-gate switches, so a checker can arm a delivery
 * failure and watch the note survive it.
 */

interface CreatedFeedbackIssue {
  note: FeedbackDeliveryNote;
  /** The issue body the real adapter would post. */
  body: string;
  issueUrl: string;
  createdAt: string;
}

interface SentFeedbackSlackPost {
  note: FeedbackDeliveryNote;
  /** The message text the real adapter would post. */
  text: string;
  postedAt: string;
}

export interface FeedbackDeliveryDouble extends FeedbackDelivery {
  readonly switches: FaultSwitches;
  /** Every issue create the double accepted, oldest first. */
  readonly issues: readonly CreatedFeedbackIssue[];
  /** Every Slack post the double accepted, oldest first. */
  readonly slackPosts: readonly SentFeedbackSlackPost[];
}

export function createFeedbackDeliveryDouble(): FeedbackDeliveryDouble {
  const issues: CreatedFeedbackIssue[] = [];
  const slackPosts: SentFeedbackSlackPost[] = [];
  const { gate, switches } = createFaultGate('the feedback delivery');

  return {
    switches,
    issues,
    slackPosts,

    async createFeedbackIssue(note: FeedbackDeliveryNote): Promise<FeedbackIssueResult> {
      await gate();
      const issueUrl = `https://github.com/obvious-labs/pigeon/issues/${issues.length + 101}`;
      issues.push({
        note: { ...note },
        body: feedbackIssueBody(note),
        issueUrl,
        createdAt: new Date().toISOString(),
      });
      return { ok: true, issueUrl };
    },

    async postFeedbackSlackMessage(note: FeedbackDeliveryNote): Promise<FeedbackSlackResult> {
      await gate();
      slackPosts.push({
        note: { ...note },
        text: feedbackSlackText(note),
        postedAt: new Date().toISOString(),
      });
      return { ok: true };
    },
  };
}
