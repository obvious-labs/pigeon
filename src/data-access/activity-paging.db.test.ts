/**
 * The activity logs' paging, against a real (in-process) database
 * (todo_FcBLXcfK): the keyset cursor must walk both logs without
 * duplicating or skipping a row, must return exactly the page size at a
 * boundary, must end honestly, and must never page across workspaces.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { desc, eq } from 'drizzle-orm';

import { listWorkspaceActivity } from './ami';
import { hasLoggedDetail, listActivity } from './conversations';
import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  nextActivityCursor,
} from './activity-paging';
import {
  buildActivityLogEntry,
  buildConversation,
  buildCustomer,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { activityLog, conversation, customer, organization, pigeonhole } from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

const SEED_BASE = new Date('2026-12-10T10:00:00.000Z');

/** The cursor pointing strictly before every seeded row, as a decoded cursor. */
function cursorBeforeEveryRow(): NonNullable<ReturnType<typeof decodeActivityCursor>> {
  return { createdAt: new Date(SEED_BASE.getTime() + 60_000), id: 'zzz' };
}

describe('activity log paging (seeded PGlite, todo_FcBLXcfK)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let conversationId: string;
  let foreignConversationId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client?.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, sortOrder: 0 }),
        buildPigeonhole({ organizationId: otherOrgId, sortOrder: 0 }),
      ])
      .returning();
    const customers = await db
      .insert(customer)
      .values([
        buildCustomer({ organizationId: orgId }),
        buildCustomer({ organizationId: otherOrgId }),
      ])
      .returning();
    const conversations = await db
      .insert(conversation)
      .values([
        buildConversation({
          organizationId: orgId,
          pigeonholeId: must(holes[0], 'pigeonhole').id,
          customerId: must(customers[0], 'customer').id,
        }),
        buildConversation({
          organizationId: otherOrgId,
          pigeonholeId: must(holes[1], 'pigeonhole').id,
          customerId: must(customers[1], 'customer').id,
        }),
      ])
      .returning();
    conversationId = must(conversations[0], 'conversation').id;
    foreignConversationId = must(conversations[1], 'conversation').id;
  });

  /**
   * Seed `n` activity rows one second apart, so the first insert is the
   * log's newest row.
   */
  async function seedActivity(
    n: number,
    overrides: Partial<typeof activityLog.$inferInsert> = {},
  ): Promise<void> {
    const base = SEED_BASE.getTime();
    await db.insert(activityLog).values(
      Array.from({ length: n }, (_, i) =>
        buildActivityLogEntry({
          organizationId: orgId,
          conversationId: null,
          createdAt: new Date(base - i * 1000),
          ...overrides,
        }),
      ),
    );
  }

  /** The last row of a page, as an opaque cursor, the way the UI carries it. */
  function cursorAfter(rows: Array<{ id: string; createdAt: Date | string }>): string {
    const last = rows[rows.length - 1];
    if (!last) throw new Error('no rows to carry a cursor');
    return encodeActivityCursor({ createdAt: new Date(last.createdAt), id: last.id });
  }

  /** Page through a log from its top, walking cursors until the end. */
  async function pageThrough(
    read: (cursor: string | null) => Promise<Array<{ id: string; createdAt: Date | string }>>,
  ): Promise<string[]> {
    const ids: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page += 1) {
      const rows = await read(cursor);
      ids.push(...rows.map((row) => row.id));
      cursor = nextActivityCursor(
        rows.map((row) => ({ id: row.id, createdAt: new Date(row.createdAt) })),
      );
      if (cursor === null) break;
    }
    return ids;
  }

  it('pages the workspace feed 30 at a time with no duplicates or skips', async () => {
    await seedActivity(70);
    await seedActivity(3, { organizationId: otherOrgId });

    const pages: string[][] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page += 1) {
      const rows = await listWorkspaceActivity(
        db,
        orgId,
        cursor ? decodeActivityCursor(cursor) : null,
      );
      pages.push(rows.map((row) => row.entry.id));
      cursor = nextActivityCursor(
        rows.map((row) => ({ id: row.entry.id, createdAt: new Date(row.entry.createdAt) })),
      );
      if (cursor === null) break;
    }

    // Exactly the page size at both boundaries, and a short last page.
    expect(pages).toHaveLength(3);
    expect(pages[0]).toHaveLength(ACTIVITY_PAGE_SIZE);
    expect(pages[1]).toHaveLength(ACTIVITY_PAGE_SIZE);
    expect(pages[2]).toHaveLength(10);

    // No duplicates, no skips: the walk equals one full ordered read of
    // this workspace's log alone.
    const walked = pages.flat();
    const everything = await db
      .select({ id: activityLog.id })
      .from(activityLog)
      .where(eq(activityLog.organizationId, orgId))
      .orderBy(desc(activityLog.createdAt), desc(activityLog.id));
    expect(walked).toEqual(everything.map((row) => row.id));
    expect(new Set(walked).size).toBe(walked.length);

    // And past the end, the log stays empty: no row comes back twice.
    const lastWalked = walked[walked.length - 1] ?? '';
    const past = await listWorkspaceActivity(
      db,
      orgId,
      decodeActivityCursor(encodeActivityCursor(await rowById(lastWalked))),
    );
    expect(past).toEqual([]);
  });

  /** The activity row an id names (the feed rows carry the whole entry). */
  async function rowById(id: string): Promise<{ id: string; createdAt: Date }> {
    const rows = await db
      .select({ id: activityLog.id, createdAt: activityLog.createdAt })
      .from(activityLog);
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`no activity row ${id}`);
    return row;
  }

  it('never skips or duplicates rows sharing one timestamp', async () => {
    // Seven rows per second: two page boundaries fall inside same-second
    // groups, where only the id tie-break orders the rows.
    const base = SEED_BASE.getTime();
    await db.insert(activityLog).values(
      Array.from({ length: 70 }, (_, i) =>
        buildActivityLogEntry({
          organizationId: orgId,
          createdAt: new Date(base - Math.floor(i / 7) * 1000),
        }),
      ),
    );

    const walked = await pageThrough((cursor) =>
      listWorkspaceActivity(db, orgId, cursor ? decodeActivityCursor(cursor) : null).then((rows) =>
        rows.map((row) => ({ id: row.entry.id, createdAt: new Date(row.entry.createdAt) })),
      ),
    );
    expect(new Set(walked).size).toBe(walked.length);
    const everything = await db
      .select({ id: activityLog.id })
      .from(activityLog)
      .orderBy(desc(activityLog.createdAt), desc(activityLog.id));
    expect(walked).toEqual(everything.map((row) => row.id));
  });

  it('the workspace feed ends honestly for a log shorter than one page', async () => {
    await seedActivity(5);
    const rows = await listWorkspaceActivity(db, orgId);
    expect(rows).toHaveLength(5);
    expect(
      nextActivityCursor(
        rows.map((row) => ({ id: row.entry.id, createdAt: new Date(row.entry.createdAt) })),
      ),
    ).toBeNull();
  });

  it('the per-conversation log honors the page size and pages the rest', async () => {
    await seedActivity(45, { conversationId });

    const first = await listActivity(db, orgId, conversationId);
    expect(first).toHaveLength(ACTIVITY_PAGE_SIZE);
    const second = await listActivity(
      db,
      orgId,
      conversationId,
      decodeActivityCursor(cursorAfter(first)),
    );
    expect(second).toHaveLength(15);
    expect(new Set([...first, ...second].map((row) => row.id)).size).toBe(45);

    // The last page is short, so the walk ends there: nothing follows.
    const third = await listActivity(
      db,
      orgId,
      conversationId,
      decodeActivityCursor(cursorAfter(second)),
    );
    expect(third).toEqual([]);
  });

  it('a foreign conversationId returns nothing, through any cursor', async () => {
    await seedActivity(5, { conversationId });

    const foreign = await listActivity(db, orgId, foreignConversationId);
    expect(foreign).toEqual([]);

    // The other workspace's conversation stays invisible to this
    // workspace even when the cursor points into its own log.
    const mine = await listActivity(db, orgId, conversationId);
    const scoped = await listActivity(
      db,
      orgId,
      foreignConversationId,
      decodeActivityCursor(cursorAfter(mine)),
    );
    expect(scoped).toEqual([]);
  });

  it("a workspace can never page into another workspace's feed", async () => {
    await seedActivity(5);
    await seedActivity(5, { organizationId: otherOrgId });

    // A cursor ahead of every seeded row still returns only the other
    // workspace's own rows, never this workspace's.
    const otherRows = await listWorkspaceActivity(db, otherOrgId, cursorBeforeEveryRow());
    expect(otherRows).toHaveLength(5);
    expect(otherRows.every((row) => row.entry.organizationId === otherOrgId)).toBe(true);
  });

  it('the fallback idempotency check reads an existence query, not the rows', async () => {
    await seedActivity(3, { conversationId, detail: 'The fallback email went out.' });

    expect(await hasLoggedDetail(db, orgId, conversationId, 'The fallback email went out.')).toBe(
      true,
    );
    expect(await hasLoggedDetail(db, orgId, conversationId, 'Never written.')).toBe(false);
    // Scope holds: the same detail is not this workspace's row under
    // another workspace's organization or a foreign conversation.
    expect(
      await hasLoggedDetail(db, otherOrgId, conversationId, 'The fallback email went out.'),
    ).toBe(false);
    expect(
      await hasLoggedDetail(db, orgId, foreignConversationId, 'The fallback email went out.'),
    ).toBe(false);
  });
});
