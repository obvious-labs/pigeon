/**
 * The retention sweep's destructive paths over PGlite (issue #332): the
 * sweep deletes only completed conversations older than the window, in
 * that workspace only, recording each deleting sweep through the #331
 * recorder in the same transaction. A sweep with nothing past the
 * window deletes nothing and records nothing; the change event rides
 * the same transaction rule.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  conversation,
  customer,
  message,
  organization,
  pigeonhole,
  securityEvent,
  user,
} from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { listRetentionWorkspaces, setRetentionDays, sweepRetentionForWorkspace } from './retention';
import { retentionSweptDetail } from '@/core/security/events';

describe('the retention sweep', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  /** One conversation in the seeded workspace, with a message under it. */
  async function seedConversation(
    organizationId: string,
    holeId: string,
    input: { status: 'needs_you' | 'done'; daysOld: number },
  ): Promise<string> {
    const customerRow = (
      await db
        .insert(customer)
        .values([buildCustomer({ organizationId, name: 'Bright Kite' })])
        .returning()
    )[0]!;
    const conversationRow = (
      await db
        .insert(conversation)
        .values([
          buildConversation({
            organizationId,
            pigeonholeId: holeId,
            customerId: customerRow.id,
            status: input.status,
            doneAt:
              input.status === 'done' ? new Date(Date.now() - input.daysOld * 86400000) : null,
          }),
        ])
        .returning()
    )[0]!;
    await db
      .insert(message)
      .values([buildMessage({ conversationId: conversationRow.id, organizationId })]);
    return conversationRow.id;
  }

  /** One workspace, its pigeonhole, and nothing else. */
  async function seedWorkspace(days: number | null): Promise<{
    organizationId: string;
    holeId: string;
  }> {
    await truncateAll(db);
    const person = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (
      await db
        .insert(organization)
        .values([buildOrganization({ retentionDays: days })])
        .returning()
    )[0]!;
    const hole = (
      await db
        .insert(pigeonhole)
        .values([buildPigeonhole({ organizationId: org.id })])
        .returning()
    )[0]!;
    void person;
    return { organizationId: org.id, holeId: hole.id };
  }

  it('deletes only completed conversations older than the window, with one event', async () => {
    const { organizationId, holeId } = await seedWorkspace(30);
    const staleDone = await seedConversation(organizationId, holeId, {
      status: 'done',
      daysOld: 40,
    });
    const freshDone = await seedConversation(organizationId, holeId, {
      status: 'done',
      daysOld: 2,
    });
    const staleOpen = await seedConversation(organizationId, holeId, {
      status: 'needs_you',
      daysOld: 90,
    });

    const result = await sweepRetentionForWorkspace(db, {
      organizationId,
      retentionDays: 30,
      actorUserId: null,
      buildDetail: (deleted) => retentionSweptDetail(30, deleted),
    });
    expect(result.deleted).toBe(1);

    const remaining = await db.select({ id: conversation.id }).from(conversation);
    expect(remaining.map((row) => row.id).sort()).toEqual([freshDone, staleOpen].sort());
    // The deleted conversation's messages went with it.
    expect(
      await db
        .select({ id: message.id })
        .from(message)
        .where(eq(message.conversationId, staleDone)),
    ).toHaveLength(0);

    // One event, in the same log the screen reads.
    const events = await db
      .select({ action: securityEvent.action, detail: securityEvent.detail })
      .from(securityEvent);
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('retention_swept');
    expect(events[0]?.detail).toBe(
      '1 completed conversation older than 30 days was deleted by the retention sweep.',
    );
  });

  it('records nothing when nothing is past the window', async () => {
    const { organizationId, holeId } = await seedWorkspace(30);
    await seedConversation(organizationId, holeId, { status: 'done', daysOld: 2 });
    const result = await sweepRetentionForWorkspace(db, {
      organizationId,
      retentionDays: 30,
      actorUserId: null,
      buildDetail: (deleted) => retentionSweptDetail(30, deleted),
    });
    expect(result).toEqual({ deleted: 0 });
    expect(await db.select({ id: securityEvent.id }).from(securityEvent)).toHaveLength(0);
    expect(await db.select({ id: conversation.id }).from(conversation)).toHaveLength(1);
  });

  it('serves only the workspaces that set a window', async () => {
    const { organizationId: offWorkspace, holeId: offHole } = await seedWorkspace(null);
    await seedConversation(offWorkspace, offHole, { status: 'done', daysOld: 400 });
    expect(await listRetentionWorkspaces(db)).toHaveLength(0);
    const { organizationId: withWindow, holeId: onHole } = await seedWorkspace(60);
    await seedConversation(withWindow, onHole, { status: 'done', daysOld: 400 });
    const workspaces = await listRetentionWorkspaces(db);
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0]).toMatchObject({ organizationId: withWindow, retentionDays: 60 });
  });

  it('records the window change through the recorder in the same transaction', async () => {
    const { organizationId } = await seedWorkspace(null);
    const person = (await db.select({ id: user.id }).from(user).limit(1))[0]!;
    await setRetentionDays(db, {
      organizationId,
      days: 90,
      actorUserId: person.id,
      detail:
        'The retention window was set: completed conversations older than 90 days are deleted.',
    });
    const events = await db
      .select({ action: securityEvent.action, detail: securityEvent.detail })
      .from(securityEvent);
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('retention_changed');
    expect(events[0]?.detail).toBe(
      'The retention window was set: completed conversations older than 90 days are deleted.',
    );
    const stored = (
      await db
        .select({ days: organization.retentionDays })
        .from(organization)
        .where(eq(organization.id, organizationId))
    )[0];
    expect(stored?.days).toBe(90);
  });
});
