import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { connectNotion } from './connect';
import { NOTION_NOT_AVAILABLE_COPY } from './copy';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

/**
 * OD-8 (decision 0016): no live Notion adapter exists in v1, so a deployed
 * environment (preview or production) must refuse the connect honestly
 * instead of letting the emulated double write a connected row. Sandbox
 * and CI keep the double — the W-55 behavior is unchanged there.
 */

const DEPLOYED_ENVS = ['preview', 'production'] as const;
const EMULATED_ENV = { appEnv: 'ci' } satisfies Pick<Env, 'appEnv'>;

async function notionRow(db: TestDb, organizationId: string) {
  const rows = await db.db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'notion')))
    .limit(1);
  return rows[0];
}

describe('the Notion connect flow (OD-8, decision 0016)', () => {
  let db: TestDb;

  beforeEach(async () => {
    db = await testDb();
  });

  afterEach(async () => {
    await db.client.close();
  });

  async function newWorkspace(): Promise<{ organizationId: string; userId: string }> {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    return { organizationId: org[0]!.id, userId: member[0]!.id };
  }

  for (const appEnv of DEPLOYED_ENVS) {
    it(`refuses ${appEnv} with the owner-accepted words and writes no row`, async () => {
      const { organizationId, userId } = await newWorkspace();
      const result = await connectNotion(
        db.db,
        { appEnv },
        { organizationId, connectedById: userId },
      );
      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: NOTION_NOT_AVAILABLE_COPY });
      expect(await notionRow(db, organizationId)).toBeUndefined();
    });
  }

  it('still connects through the double on sandbox and CI (W-55 unchanged)', async () => {
    const { organizationId, userId } = await newWorkspace();
    const result = await connectNotion(db.db, EMULATED_ENV, {
      organizationId,
      connectedById: userId,
    });
    expect(result.ok).toBe(true);
    expect(await notionRow(db, organizationId)).toMatchObject({
      state: 'connected',
      externalAccount: '3 pages',
    });
  });
});
