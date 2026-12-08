import { describe, expect, it } from 'vitest';

import { createFeedbackDeliveryDouble } from './feedback-delivery-double';
import type { FeedbackDeliveryNote } from '@/integrations/feedback-delivery/types';

const note: FeedbackDeliveryNote = {
  noteId: 'note-1',
  title: 'Snooze the whole flock',
  body: 'Snooze the whole flock, not just one conversation.',
  authorName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  createdAt: new Date('2026-12-08T09:40:00Z'),
};

describe('the feedback-delivery double', () => {
  it('records each accepted issue create and Slack post with its content', async () => {
    const double = createFeedbackDeliveryDouble();
    const issue = await double.createFeedbackIssue(note);
    await double.postFeedbackSlackMessage(note);

    expect(issue).toEqual({
      ok: true,
      issueUrl: 'https://github.com/obvious-labs/pigeon/issues/101',
    });
    expect(double.issues).toHaveLength(1);
    expect(double.issues[0]?.body).toContain('Wren Castellanos');
    expect(double.slackPosts).toHaveLength(1);
    expect(double.slackPosts[0]?.text).toContain('Bird Seed');
  });

  it('fails both halves under an armed fault, like the real providers would', async () => {
    const double = createFeedbackDeliveryDouble();
    double.switches.failWith('down');
    await expect(double.createFeedbackIssue(note)).rejects.toThrow();
    await expect(double.postFeedbackSlackMessage(note)).rejects.toThrow();
    expect(double.issues).toHaveLength(0);
    expect(double.slackPosts).toHaveLength(0);
    double.switches.reset();
    await expect(double.postFeedbackSlackMessage(note)).resolves.toEqual({ ok: true });
  });
});
