import { describe, expect, it } from 'vitest';

import {
  feedbackAuthorName,
  feedbackIssueBody,
  feedbackIssueTitle,
  feedbackSlackText,
  feedbackTimestamp,
} from './message';
import type { FeedbackDeliveryNote } from './types';

const note: FeedbackDeliveryNote = {
  noteId: 'note-1',
  title: 'Let us snooze a whole flock, not just one conversation.',
  body: 'Let us snooze a whole flock, not just one conversation.\nIt would save me a dozen clicks a day.',
  authorName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  createdAt: new Date('2026-12-08T09:40:00Z'),
};

describe('feedbackIssueTitle', () => {
  it('uses the note’s first line', () => {
    expect(feedbackIssueTitle(note.body)).toBe(
      'Let us snooze a whole flock, not just one conversation.',
    );
  });

  it('truncates a long first line on a word boundary with an ellipsis', () => {
    const long = 'The composer loses my draft whenever I click away to check another conversation';
    const title = feedbackIssueTitle(`${long} and that is the whole story`);
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.endsWith('…')).toBe(true);
    expect(title).not.toContain('and');
  });

  it('survives a first line with no spaces at all', () => {
    const title = feedbackIssueTitle(`${'x'.repeat(120)}\nsecond line`);
    expect(title.length).toBe(80);
    expect(title.endsWith('…')).toBe(true);
  });
});

describe('feedbackTimestamp', () => {
  it('renders the save time in UTC so the makers see one clock', () => {
    expect(feedbackTimestamp(note.createdAt)).toBe('Dec 8, 2026, 9:40 AM UTC');
  });
});

describe('feedbackAuthorName', () => {
  it('falls back honestly when the author row is gone', () => {
    expect(feedbackAuthorName(null)).toBe('A teammate');
    expect(feedbackAuthorName('Nell Abara')).toBe('Nell Abara');
  });
});

describe('feedbackIssueBody', () => {
  it('carries the full note, the author, the workspace, the time, and the place', () => {
    const body = feedbackIssueBody(note);
    expect(body).toContain('It would save me a dozen clicks a day.');
    expect(body).toContain('Wren Castellanos');
    expect(body).toContain('the Bird Seed workspace');
    expect(body).toContain('Dec 8, 2026, 9:40 AM UTC');
    expect(body).toContain('Feedback screen');
    // The dedupe marker a re-invocation searches for instead of re-creating.
    expect(body).toContain('feedback-note:note-1');
  });
});

describe('feedbackSlackText', () => {
  it('carries the same content shaped for a channel message', () => {
    const text = feedbackSlackText(note);
    expect(text.startsWith('New feedback note: Let us snooze a whole flock')).toBe(true);
    expect(text).toContain('It would save me a dozen clicks a day.');
    expect(text).toContain('Wren Castellanos');
    expect(text).toContain('the Bird Seed workspace');
    expect(text).toContain('Dec 8, 2026, 9:40 AM UTC');
    expect(text).toContain('Feedback screen');
  });
});
