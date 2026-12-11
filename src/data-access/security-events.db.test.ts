import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { securityEvent } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { listSecurityEvents, recordSecurityEvent } from './security-events';
import { decodeActivityCursor, encodeActivityCursor } from './activity-paging';
import { member, organization, user } from '@/db/schema';

/**
 * The security event log's data access over PGlite (issue #331): the
 * append-only writer and the paged, workspace-scoped read. The paging
 * rides the activity logs' keyset, so the same-second rows never
 * duplicate or skip across a page boundary.
 */
describe('security events data access', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;
  let actorId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    organizationId = org!.id;
    const [person] = await db.insert(user).values(buildUser()).returning();
    actorId = person!.id;
    await db.insert(member).values(buildMember({ organizationId, userId: actorId, role: 'owner' }));
  });

  afterAll(async () => {
    await client.close();
  });

  async function countRows(): Promise<number> {
    const rows = await db.select().from(securityEvent);
    return rows.length;
  }

  it('appends one row with the actor, the workspace and a timestamp', async () => {
    const before = await countRows();
    const inserted = await recordSecurityEvent(db, {
      organizationId,
      action: 'sign_in',
      detail: 'Signed in.',
      actorUserId: actorId,
    });
    expect(inserted.id).toBeTruthy();
    expect(inserted.organizationId).toBe(organizationId);
    expect(inserted.action).toBe('sign_in');
    expect(inserted.detail).toBe('Signed in.');
    expect(inserted.actorUserId).toBe(actorId);
    expect(inserted.createdAt.getTime()).toBeGreaterThan(0);
    expect(await countRows()).toBe(before + 1);
  });

  it('lists newest first, joined with the actor name', async () => {
    await recordSecurityEvent(db, {
      organizationId,
      action: 'sign_out',
      detail: 'Signed out.',
      actorUserId: actorId,
    });
    const rows = await listSecurityEvents(db, organizationId);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]!.event.action).toBe('sign_out');
    expect(rows[0]!.actorName).toBe('Wren Castellanos');
  });

  it('never lists another workspace rows', async () => {
    const [other] = await db.insert(organization).values(buildOrganization()).returning();
    await recordSecurityEvent(db, {
      organizationId: other!.id,
      action: 'sign_in',
      detail: 'Signed in.',
      actorUserId: null,
    });
    const rows = await listSecurityEvents(db, organizationId);
    expect(rows.every((row) => row.event.organizationId === organizationId)).toBe(true);
  });

  it('pages 30 rows at a time with no duplicates or skips', async () => {
    // 35 rows, one second apart, so the keyset's timestamp half does the
    // ordering and the id tie-break is only ever a safety net.
    const base = new Date('2026-12-01T00:00:00Z').getTime();
    await db.insert(securityEvent).values(
      Array.from({ length: 35 }, (_, i) => ({
        id: `se-page-${i}`,
        organizationId,
        action: 'two_step_on',
        detail: `Event ${i}.`,
        actorUserId: actorId,
        createdAt: new Date(base + i * 1000),
      })),
    );
    const seen: string[] = [];
    let cursor: ReturnType<typeof decodeActivityCursor> = null;
    for (let page = 0; page < 5; page += 1) {
      const rows = await listSecurityEvents(db, organizationId, cursor);
      // The first page is exactly one page; the rest read until the log's
      // honest end, since earlier tests in this file add their own rows.
      if (page === 0) expect(rows.length).toBe(30);
      seen.push(...rows.map((row) => row.event.detail));
      if (rows.length === 0) break;
      cursor = decodeActivityCursor(encodeActivityCursor(rows[rows.length - 1]!.event));
    }
    const events = seen.filter((detail) => detail.startsWith('Event '));
    expect(events.length).toBe(35);
    expect(new Set(events).size).toBe(35);
  });
});
