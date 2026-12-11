import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { eq } from 'drizzle-orm';

import { updateMemberRole } from '@/core/team/service';
import { securityEvent, member, organization, user } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';

/**
 * The no-loss guarantee (issue #331, done-when 2): the event write shares
 * the action's transaction, so a mid-transaction failure takes the row
 * back with the action. Proven by dropping the event table mid-transaction
 * and asserting the role change died with it.
 */
describe('security event atomicity', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;
  let actorId: string;
  let memberId: string;
  let originalUserId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    organizationId = org!.id;
    const [actor] = await db.insert(user).values(buildUser()).returning();
    actorId = actor!.id;
    await db.insert(member).values(buildMember({ organizationId, userId: actorId, role: 'owner' }));
    // The member whose role is about to change, with a real user row so
    // the person lookup inside the transaction finds a name.
    const [target] = await db.insert(user).values(buildUser()).returning();
    originalUserId = target!.id;
    const row = await db
      .insert(member)
      .values(buildMember({ organizationId, userId: originalUserId, role: 'member' }))
      .returning();
    memberId = row[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  it('rolls the event back with the action when the transaction fails', async () => {
    // A check constraint that rejects every action turns the event insert
    // into the mid-transaction failure: the role update inside succeeds,
    // the event insert then throws, and the whole transaction must roll
    // back. The table survives, so nothing may survive half-applied.
    await client.exec(
      `ALTER TABLE security_event ADD CONSTRAINT no_events CHECK (action = 'impossible')`,
    );
    try {
      await updateMemberRole(db, {
        organizationId,
        memberId,
        role: 'owner',
        actorUserId: actorId,
      });
      throw new Error('expected updateMemberRole to reject');
    } catch (error) {
      expect((error as Error).message).not.toBe('expected updateMemberRole to reject');
    }
    // The action itself is gone: the member is still a plain member.
    const rows = await db.select().from(member).where(eq(member.id, memberId));
    expect(rows[0]!.role).toBe('member');
    // And the log has no row to show for it.
    const events = await db.select().from(securityEvent);
    expect(events.length).toBe(0);
  });
});
