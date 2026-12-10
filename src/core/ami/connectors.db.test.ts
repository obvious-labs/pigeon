import { and, asc, eq, isNull, notInArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { answerConversation } from './answer';
import { amiModel } from './connectors';
import { resetWorkspace } from '@/db/seed/seedWorkspace';
import { conversation, pigeonhole } from '@/db/schema';
import { testDb, type TestDb } from '@/testing/testDb';

/**
 * Regression (T7, 2026-12-09): "Ask Ami for a starting point" failed with
 * "That can't be done now" on a fresh seed. The bare `amiModel()` factory
 * left the emulated double on its built-in default sort — 'how-to', the
 * Bird Seed's name-key slug, not a hole id ('ph-how_to') — so the re-sort
 * FK-violated inside answerConversation and surfaced as model_down.
 * These tests pin the fix: the factory resolves the workspace's real
 * pigeonholes, and a re-sort through it lands on a hole id the table holds.
 */
describe('amiModel slug resolution (W-55 regression: the how-to FK violation)', () => {
  let harness: TestDb;

  beforeAll(async () => {
    harness = await testDb();
    await resetWorkspace(harness.db);
  });

  afterAll(async () => {
    await harness.client.close();
  });

  it("builds the model against the workspace's real pigeonhole ids", async () => {
    // The factory itself must not throw, and the double it builds must sort
    // into a hole the pigeonhole table actually holds. Without the fix the
    // bare factory gives the double its 'how-to' slug default instead.
    const ami = await amiModel(harness.db, 'org-birdseed');
    const outcome = await ami.sort({ conversationId: 'c-any', text: 'How do I export?' });
    const holes = await harness.db.select().from(pigeonhole);
    expect(holes.map((hole) => hole.id)).toContain(outcome.pigeonholeId);
  });

  it('a re-sort through the factory lands on a real hole and drafts (the Ask Ami path)', async () => {
    // Pick an open conversation in an ordinary hole (no handoff, not a
    // reserved slug — a reserved hole refuses to draft by identity now,
    // whatever its stored level) and put that hole at Ask first, so the
    // expected outcome is a draft, not a legitimate skip. The seed carries
    // a handed-off row (legal_and_security), and the answerer now refuses
    // to draft for a handoff (W-3, retest defect 7), so the Ask-Ami subject
    // must be a conversation Ami is actually allowed to draft for.
    const conversationRows = await harness.db
      .select({ conv: conversation })
      .from(conversation)
      .innerJoin(pigeonhole, eq(conversation.pigeonholeId, pigeonhole.id))
      .where(
        and(
          eq(conversation.organizationId, 'org-birdseed'),
          isNull(conversation.handoffReason),
          // Reserved slugs refuse to draft by identity, whatever their
          // stored level — the Ask-Ami path needs an ordinary hole.
          notInArray(pigeonhole.nameKey, ['needs-a-human', 'shooed']),
        ),
      )
      .orderBy(asc(conversation.id))
      .limit(1);
    const conv = conversationRows[0]?.conv;
    expect(conv).toBeDefined();
    await harness.db
      .update(pigeonhole)
      .set({ autonomy: 'ask_first' })
      .where(eq(pigeonhole.id, conv!.pigeonholeId));

    const ami = await amiModel(harness.db, 'org-birdseed');
    const result = await answerConversation(harness.db, ami, {
      organizationId: 'org-birdseed',
      conversationId: conv!.id,
    });
    // model_down is exactly what the FK violation surfaced as before the fix.
    expect(result).toEqual({ ok: true, outcome: 'drafted' });
  });
});
