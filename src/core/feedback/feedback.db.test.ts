import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTeamNote, listTeamNotes } from './feedback';
import { recordFeedbackIssue } from '@/data-access/feedback';
import { feedbackNote, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';

describe('feedback notes (W-81, W-82)', () => {
  let db: TestDb;

  beforeAll(async () => {
    db = await testDb();
  });

  afterAll(async () => {
    await db.client.close();
  });

  it('creates a note as Received by its writer', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    const result = await createTeamNote(db.db, {
      organizationId: org[0]!.id,
      authorId: author[0]!.id,
      body: 'Let us snooze a whole flock, not just one conversation.',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.note.status).toBe('received');
      expect(result.note.authorName).toBe('Wren Castellanos');
      expect(result.note.body).toBe('Let us snooze a whole flock, not just one conversation.');
    }
  });

  it('refuses an empty note, even one of only whitespace', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    for (const body of ['', '   ']) {
      const result = await createTeamNote(db.db, {
        organizationId: org[0]!.id,
        authorId: author[0]!.id,
        body,
      });
      expect(result, JSON.stringify(body)).toEqual({ ok: false, reason: 'empty' });
    }
  });

  it('stores the trimmed body', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    const result = await createTeamNote(db.db, {
      organizationId: org[0]!.id,
      authorId: author[0]!.id,
      body: '  Dark mode, please  ',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.note.body).toBe('Dark mode, please');
    }
  });

  it('shows the makers’ GitHub issue link once delivery lands (CK-14)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    const organizationId = org[0]!.id;
    const result = await createTeamNote(db.db, {
      organizationId,
      authorId: author[0]!.id,
      body: 'The snooze picker forgets the half-hour options.',
    });
    if (!result.ok) throw new Error('the test note was refused');
    const noteId = result.note.id;

    // Before delivery lands the screen shows no link — only the status.
    const before = await listTeamNotes(db.db, organizationId);
    expect(before[0]!.issueUrl).toBeNull();

    // Once the delivery records the issue, the screen can link to it and
    // its later status; a failed delivery leaves the link off and the note
    // still listed (never-lost rule).
    const issueUrl = 'https://github.com/obvious-labs/pigeon/issues/187';
    await recordFeedbackIssue(db.db, noteId, issueUrl);
    const after = await listTeamNotes(db.db, organizationId);
    expect(after[0]!.issueUrl).toBe(issueUrl);
    expect(after[0]!.statusLabel).toBe('Received');
  });

  it('lists the workspace notes newest first, with each status label', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    const organizationId = org[0]!.id;
    // The makers' statuses arrive out of band; pin times so the order is exact.
    await db.db.insert(feedbackNote).values([
      {
        id: 'note-planned',
        organizationId,
        authorId: author[0]!.id,
        body: 'A way to see which pigeonhole a message moved from would help when Ami re-sorts.',
        status: 'planned',
        createdAt: new Date('2026-12-03T12:00:00Z'),
      },
      {
        id: 'note-fixed',
        organizationId,
        authorId: author[0]!.id,
        body: 'The chat launcher covered our own Help button on small phones.',
        status: 'fixed',
        createdAt: new Date('2026-11-26T12:00:00Z'),
      },
    ]);
    const result = await createTeamNote(db.db, {
      organizationId,
      authorId: author[0]!.id,
      body: 'Let us snooze a whole flock, not just one conversation.',
    });
    expect(result.ok).toBe(true);

    const notes = await listTeamNotes(db.db, organizationId);
    expect(notes.map((n) => n.body)).toEqual([
      'Let us snooze a whole flock, not just one conversation.',
      'A way to see which pigeonhole a message moved from would help when Ami re-sorts.',
      'The chat launcher covered our own Help button on small phones.',
    ]);
    expect(notes.map((n) => n.statusLabel)).toEqual(['Received', 'Planned', 'Fixed']);
  });

  it('shows no other workspace notes (W-82)', async () => {
    const orgA = await db.db
      .insert(organization)
      .values(buildOrganization({ name: 'Workspace A' }))
      .returning();
    const orgB = await db.db
      .insert(organization)
      .values(buildOrganization({ name: 'Workspace B' }))
      .returning();
    const author = await db.db.insert(user).values(buildUser()).returning();
    await createTeamNote(db.db, {
      organizationId: orgA[0]!.id,
      authorId: author[0]!.id,
      body: 'For the eyes of A',
    });
    await createTeamNote(db.db, {
      organizationId: orgB[0]!.id,
      authorId: author[0]!.id,
      body: 'For the eyes of B',
    });
    const seenByA = await listTeamNotes(db.db, orgA[0]!.id);
    expect(seenByA.map((n) => n.body)).toEqual(['For the eyes of A']);
  });
});
