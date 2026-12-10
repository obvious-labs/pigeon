import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { deliverTeamNote } from './delivery';
import { createTeamNote } from './feedback';
import { feedbackNote, organization, user } from '@/db/schema';
import { createFeedbackDeliveryDouble } from '@/emulated/feedback-delivery-double';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';

/**
 * The doubled delivery run (woc_feedbackDeliv1): a saved note is delivered
 * as exactly one GitHub-issue create and one Slack post, a re-invocation is
 * a no-op, and a delivery failure leaves the note saved and the submission
 * response successful. The doubles are hand-written — no emulator exists
 * for GitHub or Slack.
 */
describe('feedback note delivery (woc_feedbackDeliv1)', () => {
  let db: TestDb;

  beforeAll(async () => {
    db = await testDb();
  });

  afterAll(async () => {
    await db.client.close();
  });

  /** Submit one note as the screen does, and return its row and workspace. */
  async function submitNote(body: string) {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    const submitted = await createTeamNote(db.db, {
      organizationId: org[0]!.id,
      authorId: author[0]!.id,
      body,
    });
    if (!submitted.ok) throw new Error('the test note was refused');
    return { submitted, workspaceName: org[0]!.name, noteId: submitted.note.id };
  }

  it('delivers a saved note as exactly one issue create and one Slack post', async () => {
    const { submitted } = await submitNote(
      'Let us snooze a whole flock, not just one conversation.',
    );
    const double = createFeedbackDeliveryDouble();

    await deliverTeamNote(db.db, submitted.note, double);

    expect(double.issues).toHaveLength(1);
    expect(double.slackPosts).toHaveLength(1);

    const issue = double.issues[0]!;
    // CK-14: the title is a short summary — who it is from, then the note.
    expect(issue.note.title).toBe(
      'Feedback from Bird Seed: Let us snooze a whole flock, not just one conversation.',
    );
    expect(issue.body).toContain('Let us snooze a whole flock, not just one conversation.');
    expect(issue.body).toContain('Wren Castellanos');
    expect(issue.body).toContain('the Bird Seed workspace');
    expect(issue.body).toContain('Feedback screen');

    const post = double.slackPosts[0]!;
    expect(post.text).toContain('Let us snooze a whole flock, not just one conversation.');
    expect(post.text).toContain('Wren Castellanos');
    expect(post.text).toContain('the Bird Seed workspace');
    expect(post.text).toContain('Feedback screen');

    // The attempt and its outcome are recorded on the note row.
    const rows = await db.db
      .select()
      .from(feedbackNote)
      .where(eq(feedbackNote.id, submitted.note.id));
    const stored = rows[0];
    expect(stored?.deliveryAttemptedAt).not.toBeNull();
    expect(stored?.deliveryIssueUrl).toBe(issue.issueUrl);
    expect(stored?.deliverySlackAt).not.toBeNull();
    expect(stored?.deliveryLastError).toBeNull();
  });

  it('never re-delivers a note that was already attempted', async () => {
    const { submitted } = await submitNote('A duplicate issue is never acceptable.');
    const double = createFeedbackDeliveryDouble();

    await deliverTeamNote(db.db, submitted.note, double);
    await deliverTeamNote(db.db, submitted.note, double);

    expect(double.issues).toHaveLength(1);
    expect(double.slackPosts).toHaveLength(1);
  });

  it('leaves the note saved and the submission successful when delivery fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { submitted, noteId } = await submitNote(
        'Delivery will fail, and this note must survive anyway.',
      );
      const double = createFeedbackDeliveryDouble();
      double.switches.failWith('down');

      // Delivery runs after the response and must not throw.
      await expect(deliverTeamNote(db.db, submitted.note, double)).resolves.toBeUndefined();

      const rows = await db.db.select().from(feedbackNote).where(eq(feedbackNote.id, noteId));
      const stored = rows[0];
      expect(stored).toBeDefined();
      expect(stored?.body).toBe('Delivery will fail, and this note must survive anyway.');
      expect(stored?.deliveryLastError).not.toBeNull();
      expect(double.issues).toHaveLength(0);
      expect(double.slackPosts).toHaveLength(0);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
