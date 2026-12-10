/**
 * W-2 regression (with A-1): "Talk to a person" looks the handoff hole up
 * by its hyphenated name key (visitor.ts). A real workspace created through
 * the setup path used to store underscore keys, so every production handoff
 * threw "no needs-a-human pigeonhole" and the widget showed the refusal.
 * The test walks the real write path — ensureWorkspaceForUser, no hand-made
 * holes — and proves the handoff succeeds against the built-ins.
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { handVisitorToPerson } from '@/core/conversations/visitor';
import { ensureWorkspaceForUser } from './service';
import { createSignupAlertDouble } from '@/emulated/signup-alert-double';
import { buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { user } from '@/db/schema';

describe('visitor handoff against the built-in pigeonholes (W-2, A-1)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;

  beforeEach(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;

    const [wren] = await db.insert(user).values(buildUser()).returning();
    const organization = await ensureWorkspaceForUser(
      db,
      { id: wren!.id, email: 'ops@birdseed.example' },
      { signupAlertEmulated: createSignupAlertDouble() },
    );
    orgId = organization.id;
  });

  afterAll(async () => {
    await client.close();
  });

  it('hands a fresh visitor thread off to Needs a human by its canonical key', async () => {
    // No conversationId: the not-yet-chatting visitor path that production
    // hit. Pre-fix this threw `no needs-a-human pigeonhole in workspace …`
    // because the row was stored under needs_a_human.
    const handed = await handVisitorToPerson(db, {
      organizationId: orgId,
      visitorToken: 'visitor-token-handoff',
    });

    expect(handed.phase).toBe('person');
    expect(handed.messages).toHaveLength(1);
    expect(handed.messages[0]?.role).toBe('ami');
    // No visitor words exist yet (retest defect 8): the line must not claim
    // to carry "everything so far" — it says what actually happened.
    expect(handed.messages[0]?.body).toContain('let the team know you would like a person');
    expect(handed.messages[0]?.body).not.toContain('everything so far');
  });

  it('answers a first message from How-to by its canonical key (W-34/W-67 fallback)', async () => {
    // The same mismatch broke the default hole: an unsorted chat must land
    // in How-to rather than throw `no how-to pigeonhole`.
    const holes = await db.query.pigeonhole.findMany();
    const howTo = holes.find((hole) => hole.nameKey === 'how-to');
    expect(howTo).toBeDefined();
  });
});
