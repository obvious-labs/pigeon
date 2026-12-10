import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { completeNotionConnect, connectNotion, startNotionConnect } from './connect';
import { readConnectorAccessToken } from './credentials';
import { isEncryptedCredential } from './crypto';
import { NOTION_NOT_AVAILABLE_COPY } from './copy';
import { buildSignedState } from '@/integrations/signed-state';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

/**
 * The Notion connect flow (W-55, decision 0019): the live OAuth path runs
 * wherever the app's credentials are set, and a deployed environment
 * without them refuses honestly with the decision 0017 words (decision
 * 0016's gate, narrowed by 0018). Sandboxes and CI keep the emulated
 * double. The real exchange and page count are stubbed offline.
 */

vi.mock('@/integrations/notion/real', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, exchangeNotionCode: vi.fn(), countSharedNotionPages: vi.fn() };
});

import { countSharedNotionPages, exchangeNotionCode } from '@/integrations/notion/real';

const DEPLOYED_ENVS = ['preview', 'production'] as const;
const EMULATED_ENV = { appEnv: 'ci' } satisfies Pick<Env, 'appEnv'>;
const SECRET = 'test-better-auth-secret';

const REAL_ENV = {
  appEnv: 'production',
  notionClientId: 'notion-client-1',
  notionClientSecret: 'notion-secret-1',
  betterAuthSecret: SECRET,
} satisfies Pick<Env, 'appEnv' | 'notionClientId' | 'notionClientSecret' | 'betterAuthSecret'>;

async function notionRow(db: TestDb, organizationId: string) {
  const rows = await db.db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'notion')))
    .limit(1);
  return rows[0];
}

describe('the Notion connect flow (W-55, decision 0019)', () => {
  let db: TestDb;

  beforeAll(async () => {
    db = await testDb();
  });

  beforeEach(async () => {
    await truncateAll(db.db);
    vi.mocked(exchangeNotionCode).mockReset();
    vi.mocked(countSharedNotionPages).mockReset();
  });

  afterAll(async () => {
    await db.client.close();
  });

  async function newWorkspace(): Promise<{ organizationId: string; userId: string }> {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    return { organizationId: org[0]!.id, userId: member[0]!.id };
  }

  for (const appEnv of DEPLOYED_ENVS) {
    it(`refuses an unconfigured ${appEnv} with the owner-accepted words and writes no row`, async () => {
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

  it('the start redirects to Notion with a signed, workspace-bound state when configured', () => {
    const start = startNotionConnect(
      { notionClientId: 'client-1', betterAuthSecret: SECRET, appUrl: 'https://trypigeon.app' },
      'org-1',
    );
    expect(start.mode).toBe('redirect');
    if (start.mode !== 'redirect') return;
    const url = new URL(start.url);
    expect(url.origin).toBe('https://api.notion.com');
    expect(url.pathname).toBe('/v1/oauth/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://trypigeon.app/api/connectors/notion/callback',
    );
    // The state is signed and bound to this workspace; the finish verifies it.
    expect(url.searchParams.get('state')).toMatch(/^.{1,}\..{1,}\..{1,}\..{1,}$/);
  });

  it('the start refuses with the decision 0017 words when unconfigured', () => {
    const start = startNotionConnect(
      { notionClientId: undefined, betterAuthSecret: SECRET, appUrl: 'https://trypigeon.app' },
      'org-1',
    );
    expect(start).toMatchObject({ mode: 'unconfigured', reason: NOTION_NOT_AVAILABLE_COPY });
  });

  it('the configured callback exchanges the code, counts pages, and stores the token', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeNotionCode).mockResolvedValue({
      ok: true,
      accessToken: 'notion-token',
      workspaceName: 'Bird Seed',
    });
    vi.mocked(countSharedNotionPages).mockResolvedValue({ pageCount: 142, truncated: false });
    const state = buildSignedState(organizationId, SECRET);
    const result = await completeNotionConnect(db.db, REAL_ENV, {
      organizationId,
      state,
      code: 'notion-code',
      connectedById: userId,
      redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
    });
    expect(result).toMatchObject({ ok: true });
    const row = await notionRow(db, organizationId);
    expect(row).toMatchObject({
      state: 'connected',
      scopes: 'read only',
      externalAccount: '142 pages',
    });
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain('notion-token');
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'notion' })).toBe(
      'notion-token',
    );
    // The upsert stamps the sync time the card reads (W-55).
    expect(row?.lastSyncedAt).not.toBeNull();
  });

  it('the callback refuses a state from another workspace and writes nothing', async () => {
    const { organizationId, userId } = await newWorkspace();
    const otherState = buildSignedState('org-other', SECRET);
    const result = await completeNotionConnect(db.db, REAL_ENV, {
      organizationId,
      state: otherState,
      code: 'notion-code',
      connectedById: userId,
      redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
    });
    expect(result.ok).toBe(false);
    expect(await notionRow(db, organizationId)).toBeUndefined();
  });

  it('the callback refuses a forged state and writes nothing', async () => {
    const { organizationId, userId } = await newWorkspace();
    const result = await completeNotionConnect(db.db, REAL_ENV, {
      organizationId,
      state: 'forged.state.sig',
      code: 'notion-code',
      connectedById: userId,
      redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
    });
    expect(result.ok).toBe(false);
    expect(await notionRow(db, organizationId)).toBeUndefined();
  });

  it('a deployed environment without credentials refuses the callback before any exchange', async () => {
    const { organizationId, userId } = await newWorkspace();
    const result = await completeNotionConnect(
      db.db,
      { appEnv: 'production' },
      {
        organizationId,
        state: 'whatever.state.sig.ness',
        code: 'notion-code',
        connectedById: userId,
        redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
      },
    );
    expect(result).toMatchObject({ ok: false, reason: NOTION_NOT_AVAILABLE_COPY });
    expect(exchangeNotionCode).not.toHaveBeenCalled();
    expect(await notionRow(db, organizationId)).toBeUndefined();
  });
});
