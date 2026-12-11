/**
 * The retention window's words and gate (issue #332): the card's copy,
 * the choice labels, and the range gate's refusals. The sweep's
 * destructive paths live in the db test.
 */
// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  RETENTION_CHOICES,
  RETENTION_MAX_DAYS,
  RETENTION_OFF_CHOICE,
  RETENTION_TITLE,
  changeRetention,
  retentionChoiceLabel,
  retentionState,
  retentionWords,
} from './retention';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { member, organization, user } from '@/db/schema';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

describe('the retention words', () => {
  it('say what the sweep deletes, that off is the default, and where it is recorded', () => {
    const words = retentionWords();
    expect(words).toContain(
      'Completed conversations older than the window are deleted once a day.',
    );
    expect(words).toContain('The window is off unless you set it: nothing is deleted on a clock.');
    expect(words).toContain('Deletion is permanent');
    expect(words).toContain('the security log');
  });

  it('label the choices in the owner\u2019s words', () => {
    expect(RETENTION_TITLE).toBe('Retention');
    expect(RETENTION_OFF_CHOICE).toBe('Keep completed conversations until deleted');
    expect(retentionChoiceLabel(30)).toBe('Delete completed conversations after 30 days');
    expect(RETENTION_CHOICES).toEqual([30, 60, 90, 180, 365]);
  });

  it('derive the on/off state from the stored days', () => {
    expect(retentionState(null)).toEqual({ on: false, days: null });
    expect(retentionState(30)).toEqual({ on: true, days: 30 });
  });
});

describe('the retention change gate', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;
  let ownerId: string;

  const seed = async () => {
    await truncateAll(db);
    const person = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db
      .insert(member)
      .values([{ id: randomUUID(), organizationId: org.id, userId: person.id, role: 'owner' }]);
    organizationId = org.id;
    ownerId = person.id;
  };

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    await seed();
  });

  afterAll(async () => {
    await client.close();
  });

  it('turns the window on, changes it, and turns it off', async () => {
    const on = await changeRetention(db, {
      organizationId,
      days: 30,
      actorUserId: ownerId,
    });
    expect(on).toEqual({ ok: true, days: 30 });
    const changed = await changeRetention(db, {
      organizationId,
      days: 90,
      actorUserId: ownerId,
    });
    expect(changed).toEqual({ ok: true, days: 90 });
    const off = await changeRetention(db, {
      organizationId,
      days: null,
      actorUserId: ownerId,
    });
    expect(off).toEqual({ ok: true, days: null });
    const stored = await db
      .select({ days: organization.retentionDays })
      .from(organization)
      .where(eq(organization.id, organizationId));
    expect(stored[0]?.days).toBeNull();
  });

  it('refuses a window outside the range without writing anything', async () => {
    for (const bad of [0, -5, 1.5, RETENTION_MAX_DAYS + 1]) {
      const result = await changeRetention(db, {
        organizationId,
        days: bad,
        actorUserId: ownerId,
      });
      expect(result).toEqual({ ok: false, code: 'range' });
    }
    const stored = await db
      .select({ days: organization.retentionDays })
      .from(organization)
      .where(eq(organization.id, organizationId));
    expect(stored[0]?.days).toBeNull();
  });
});
