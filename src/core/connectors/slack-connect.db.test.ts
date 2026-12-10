import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { and, eq } from 'drizzle-orm';

import { completeSlackConnect, startSlackConnect } from './connect';
import { readConnectorAccessToken } from './credentials';
import { isEncryptedCredential } from './crypto';
import { buildSlackState, verifySlackState } from '@/integrations/slack/real';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

// The real exchange and the real channel discovery hit Slack's API; the
// state checks under test run before them, and the happy paths script both
// so the connect flow can finish offline (Sa6qoabJ).
vi.mock('@/integrations/slack/real', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    exchangeSlackCode: vi.fn(),
    listSlackChannels: vi.fn(),
  };
});

import { exchangeSlackCode, listSlackChannels } from '@/integrations/slack/real';
import { slackChannel } from '@/db/schema';

const SECRET = 'test-better-auth-secret';

const REAL_ENV = {
  appEnv: 'ci',
  slackClientId: '1234.pigeon',
  slackClientSecret: 'slack-secret',
  betterAuthSecret: SECRET,
} satisfies Pick<Env, 'appEnv' | 'slackClientId' | 'slackClientSecret' | 'betterAuthSecret'>;

const EMULATED_ENV = { appEnv: 'ci' } satisfies Pick<Env, 'appEnv'>;

async function seedConnectedSlack(db: TestDb, organizationId: string, token: string) {
  await db.db.insert(connector).values({
    id: `cn-${crypto.randomUUID()}`,
    organizationId,
    kind: 'slack',
    state: 'connected',
    scopes: 'read, post',
    accessToken: token,
  });
}

async function slackRow(db: TestDb, organizationId: string) {
  const rows = await db.db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'slack')))
    .limit(1);
  return rows[0];
}

describe('Slack connect OAuth state (regression: crafted install links)', () => {
  let db: TestDb;

  beforeAll(async () => {
    db = await testDb();
  });

  beforeEach(async () => {
    await truncateAll(db.db);
    vi.mocked(exchangeSlackCode).mockReset();
    // Most state-refusal paths never reach the exchange or the discovery;
    // the tests that run the full connect script the discovery explicitly.
    vi.mocked(listSlackChannels).mockResolvedValue({ ok: true, channels: [] });
  });

  afterAll(async () => {
    await db.client.close();
  });

  async function newWorkspace(): Promise<{ organizationId: string; userId: string }> {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    return { organizationId: org[0]!.id, userId: member[0]!.id };
  }

  it('the happy path still connects: signed state, exchanged code, stored token', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-real-token',
      teamId: 'T123',
      teamName: 'Bird Seed',
    });
    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'real-code',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(true);
    const row = await slackRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain('xoxb-real-token');
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'slack' })).toBe(
      'xoxb-real-token',
    );
  });

  it('a real connect maps the channels Slack lists (Sa6qoabJ)', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-real-token',
      teamId: 'T123',
      teamName: 'Fieldnote Studio',
    });
    vi.mocked(listSlackChannels).mockResolvedValue({
      ok: true,
      channels: [
        { channelId: 'C-support', name: 'fieldnote-support' },
        { channelId: 'C-billing', name: 'fieldnote-billing' },
      ],
    });

    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'real-code',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(true);
    expect(listSlackChannels).toHaveBeenCalledWith({ botToken: 'xoxb-real-token' });

    // The routing map is true: one row per listed channel, pointed at the
    // workspace's slack connector row — what intake routes by and what
    // the card's shared-channel count reads.
    const rows = await db.db.select().from(slackChannel);
    expect(rows).toHaveLength(2);
    const connectorRow = await slackRow(db, organizationId);
    expect(connectorRow?.id).toBeDefined();
    expect(new Set(rows.map((channelRow) => channelRow.channelId))).toEqual(
      new Set(['C-support', 'C-billing']),
    );
    for (const channelRow of rows) {
      expect(channelRow.organizationId).toBe(organizationId);
      expect(channelRow.connectorId).toBe(connectorRow?.id);
    }
  });

  it('a reconnect repoints the surviving map and seeds the new channels', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-first',
      teamId: 'T123',
      teamName: 'Fieldnote Studio',
    });
    vi.mocked(listSlackChannels).mockResolvedValue({
      ok: true,
      channels: [{ channelId: 'C-support', name: 'fieldnote-support' }],
    });
    await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'first-code',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });

    // A reconnect lists one more channel and re-points the map at the
    // fresh token's connector row.
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-second',
      teamId: 'T123',
      teamName: 'Fieldnote Studio',
    });
    vi.mocked(listSlackChannels).mockResolvedValue({
      ok: true,
      channels: [
        { channelId: 'C-support', name: 'fieldnote-support' },
        { channelId: 'C-new-join', name: 'joined-later' },
      ],
    });
    const reconnect = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'second-code',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(reconnect.ok).toBe(true);

    const rows = await db.db.select().from(slackChannel);
    expect(rows).toHaveLength(2);
    const connectorRow = await slackRow(db, organizationId);
    expect(connectorRow?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(connectorRow!.accessToken!)).toBe(true);
    expect(connectorRow?.accessToken).not.toContain('xoxb-second');
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'slack' })).toBe(
      'xoxb-second',
    );
    for (const channelRow of rows) {
      expect(channelRow.connectorId).toBe(connectorRow?.id);
    }
  });

  it('a channel list Slack refuses refuses the connect and writes nothing', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-refused-list',
      teamId: 'T123',
      teamName: 'Fieldnote Studio',
    });
    vi.mocked(listSlackChannels).mockResolvedValue({ ok: false, reason: 'missing_scope' });

    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'real-code',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    // Storing a connection whose map is silently empty would leave intake
    // dropping every message — the gap this fixes — so the connect refuses
    // honestly instead, naming the failing step in Slack's answer.
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ code: 'exchange_failed' });
    if (!result.ok) {
      expect(result.reason).toContain('missing_scope');
    }
    expect(await slackRow(db, organizationId)).toBeUndefined();
  });

  it('rejects a state signed for a different workspace without touching the stored token', async () => {
    const { organizationId } = await newWorkspace();
    const { organizationId: attackerOrgId } = await newWorkspace();
    await seedConnectedSlack(db, organizationId, 'xoxb-keep-me');
    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(attackerOrgId, SECRET),
      code: 'attacker-code',
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({
      code: 'wrong_workspace',
      reason:
        'That connection was started in a different workspace. Nothing was connected. Start the connection from this workspace.',
    });
    const row = await slackRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBe('xoxb-keep-me');
  });

  it('rejects a missing state without wiping the token', async () => {
    const { organizationId } = await newWorkspace();
    await seedConnectedSlack(db, organizationId, 'xoxb-keep-me');
    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: null,
      code: 'real-code',
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ code: 'incomplete' });
    const row = await slackRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBe('xoxb-keep-me');
  });

  it('a bare callback with no state and no code is a no-op, not a refusal', async () => {
    // With an existing connection: the token survives, the state never
    // flips to refused.
    const { organizationId } = await newWorkspace();
    await seedConnectedSlack(db, organizationId, 'xoxb-keep-me');
    const bare = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: null,
      code: null,
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(bare.ok).toBe(false);
    const row = await slackRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBe('xoxb-keep-me');

    // Without any row: nothing is written either.
    const { organizationId: emptyOrgId } = await newWorkspace();
    await completeSlackConnect(db.db, REAL_ENV, {
      organizationId: emptyOrgId,
      state: null,
      code: null,
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(await slackRow(db, emptyOrgId)).toBeUndefined();
  });

  it('rejects a forged state and an expired state', async () => {
    const { organizationId } = await newWorkspace();
    const forged = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: 'nonce.other-org.abc.forged-signature',
      code: 'real-code',
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(forged.ok).toBe(false);
    expect(forged).toMatchObject({
      code: 'state_forged',
      reason: 'OAuth state signature mismatch.',
    });

    // Eleven minutes after minting, the state is stale.
    const stale = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'real-code',
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
      now: Date.now() + 11 * 60 * 1000,
    });
    expect(stale.ok).toBe(false);
    expect(stale).toMatchObject({
      code: 'state_expired',
      reason: 'OAuth state expired; start the connection again.',
    });
  });

  it('names the exchange step when Slack refuses the token exchange', async () => {
    const { organizationId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: false,
      reason:
        'Slack could not be connected: invalid_code. Nothing was connected. Try again from its card.',
    });
    const result = await completeSlackConnect(db.db, REAL_ENV, {
      organizationId,
      state: buildSlackState(organizationId, SECRET),
      code: 'real-code',
      connectedById: 'user-1',
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ code: 'exchange_failed' });
  });

  it('the emulated path still connects without credentials', async () => {
    const { organizationId, userId } = await newWorkspace();
    const result = await completeSlackConnect(db.db, EMULATED_ENV, {
      organizationId,
      state: 'emulated',
      code: 'emulated',
      connectedById: userId,
      redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(true);
    const row = await slackRow(db, organizationId);
    expect(row).toMatchObject({ state: 'connected' });
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain('xoxb-emulated');
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'slack' })).toBe(
      'xoxb-emulated',
    );
  });
});

describe('startSlackConnect state binding', () => {
  it('binds a signed, workspace-bound state into the install URL', () => {
    const start = startSlackConnect(
      {
        appEnv: 'ci',
        slackClientId: '1234.pigeon',
        betterAuthSecret: SECRET,
        appUrl: 'https://pigeon.example',
      },
      'org-123',
    );
    if (start.mode !== 'redirect') {
      throw new Error('expected the redirect mode');
    }
    const state = new URL(start.url).searchParams.get('state') ?? '';
    expect(verifySlackState(state, SECRET, Date.now())).toMatchObject({
      organizationId: 'org-123',
    });
  });

  it('refuses the redirect when no secret can sign the state, and emulates without credentials', () => {
    expect(
      startSlackConnect(
        {
          appEnv: 'ci',
          slackClientId: '1234.pigeon',
          betterAuthSecret: undefined,
          appUrl: 'https://x',
        },
        'org-123',
      ).mode,
    ).toBe('unconfigured');
    expect(
      startSlackConnect(
        {
          appEnv: 'ci',
          slackClientId: undefined,
          betterAuthSecret: SECRET,
          appUrl: 'https://x',
        },
        'org-123',
      ).mode,
    ).toBe('emulated');
  });
});

describe('the deployed-env refusal gate (OD-8, decision 0016)', () => {
  // The double's token is a marker, never a credential: a deployed
  // environment must refuse before the emulated exchange can run, and no
  // connected row may land. Both deploy targets are walked; sandbox and
  // CI keep the emulated path unchanged.
  let db: TestDb;

  beforeAll(async () => {
    db = await testDb();
  });

  beforeEach(async () => {
    await truncateAll(db.db);
    vi.mocked(exchangeSlackCode).mockReset();
    // Most state-refusal paths never reach the exchange or the discovery;
    // the tests that run the full connect script the discovery explicitly.
    vi.mocked(listSlackChannels).mockResolvedValue({ ok: true, channels: [] });
  });

  afterAll(async () => {
    await db.client.close();
  });

  async function newWorkspace(): Promise<{ organizationId: string; userId: string }> {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    return { organizationId: org[0]!.id, userId: member[0]!.id };
  }

  for (const appEnv of ['preview', 'production'] as const) {
    it(`startSlackConnect refuses ${appEnv} with the owner-accepted words when the client id is unset`, () => {
      const start = startSlackConnect(
        {
          appEnv,
          slackClientId: undefined,
          betterAuthSecret: SECRET,
          appUrl: 'https://pigeon.example',
        },
        'org-123',
      );
      expect(start).toMatchObject({
        mode: 'unconfigured',
        reason: 'Slack is not configured in this environment yet.',
      });
    });

    it(`completeSlackConnect refuses ${appEnv} before any exchange when the credentials are unset`, async () => {
      const { organizationId, userId } = await newWorkspace();
      // The hand-picked state and code a forged callback would carry: the
      // gate must refuse them before the emulated exchange runs.
      const result = await completeSlackConnect(
        db.db,
        { appEnv, betterAuthSecret: SECRET },
        {
          organizationId,
          state: 'emulated',
          code: 'emulated',
          connectedById: userId,
          redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
        },
      );
      expect(result.ok).toBe(false);
      expect(result).toMatchObject({
        code: 'not_configured',
        reason: 'Slack is not configured in this environment yet.',
      });
      expect(vi.mocked(exchangeSlackCode)).not.toHaveBeenCalled();
      expect(await slackRow(db, organizationId)).toBeUndefined();
    });

    it(`completeSlackConnect refuses ${appEnv} when only the client secret is missing`, async () => {
      // od8-1: either unset credential must refuse — a client id alone
      // cannot complete a real exchange.
      const { organizationId, userId } = await newWorkspace();
      const result = await completeSlackConnect(
        db.db,
        { appEnv, slackClientId: '1234.pigeon', betterAuthSecret: SECRET },
        {
          organizationId,
          state: 'emulated',
          code: 'emulated',
          connectedById: userId,
          redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
        },
      );
      expect(result).toMatchObject({
        ok: false,
        code: 'not_configured',
        reason: 'Slack is not configured in this environment yet.',
      });
      expect(await slackRow(db, organizationId)).toBeUndefined();
    });
  }

  it('a deployed environment with both credentials is untouched by the gate', async () => {
    const { organizationId, userId } = await newWorkspace();
    vi.mocked(exchangeSlackCode).mockResolvedValue({
      ok: true,
      botToken: 'xoxb-real',
      teamId: 'T123',
      teamName: 'Bird Seed',
    });
    const result = await completeSlackConnect(
      db.db,
      {
        appEnv: 'production',
        slackClientId: '1234.pigeon',
        slackClientSecret: 'slack-secret',
        betterAuthSecret: SECRET,
      },
      {
        organizationId,
        state: buildSlackState(organizationId, SECRET),
        code: 'real-code',
        connectedById: userId,
        redirectUri: 'https://pigeon.example/api/connectors/slack/callback',
      },
    );
    expect(result.ok).toBe(true);
    const row = await slackRow(db, organizationId);
    expect(row).toMatchObject({ state: 'connected' });
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain('xoxb-real');
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'slack' })).toBe(
      'xoxb-real',
    );
  });
});
