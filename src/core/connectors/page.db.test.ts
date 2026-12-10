import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  connectChatWidget,
  connectStripe,
  connectNotion,
  completeSlackConnect,
  disconnectConnector,
  markConnectorNeedsAttention,
  saveStarterPrompts,
  saveWidgetSites,
} from './connect';
import { needsAttentionLine } from './copy';
import { readConnectorAccessToken } from './credentials';
import { isEncryptedCredential } from './crypto';
import { armConnectorFault, resetConnectorFault } from '@/core/connectors/connector-faults';
import { loadConnectorsPageData, loadNestLeaderLine } from './page';
import type { AnyDb } from '@/data-access/types';
import { buildConnectorsView, stateChip } from './view';
import { addConnectorVote } from '@/data-access/connectors';
import { countConnectors } from '@/data-access/setup';
import { intakeSlackMessage } from '@/core/conversations/slack-intake';
import { createConnectorLookup } from '@/integrations/ami/lookup';
import { and, eq } from 'drizzle-orm';
import { connector, conversation, organization, pigeonhole, slackChannel, user } from '@/db/schema';
import type { ConnectorKind } from '@/core/shared/enums';
import { buildOrganization, buildPigeonhole, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

const EMULATED_ENV = { appEnv: 'ci' } as Pick<Env, 'appEnv'>;

const ALL_KINDS = ['gmail', 'slack', 'chat_widget', 'stripe', 'notion', 'github'] as const;

async function seedConnectorRow(
  db: TestDb,
  organizationId: string,
  kind: ConnectorKind,
  overrides: Partial<{
    state: string;
    scopes: string | null;
    externalAccount: string | null;
    lastSyncedAt: Date | null;
  }> = {},
) {
  await db.db.insert(connector).values({
    id: `cn-${crypto.randomUUID()}`,
    organizationId,
    kind,
    ...overrides,
  });
}

describe('connectors page (W-50..W-59)', () => {
  let db: TestDb;
  let organizationId: string;
  let userId: string;

  beforeAll(async () => {
    db = await testDb();
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    organizationId = org[0]!.id;
    userId = member[0]!.id;
  });

  afterAll(async () => {
    await db.client.close();
  });

  it('counts connected connectors and renders every group (W-50)', async () => {
    for (const kind of ALL_KINDS) {
      await seedConnectorRow(db, organizationId, kind, {
        state: 'connected',
        scopes: kind === 'gmail' ? 'read, send' : null,
        externalAccount: kind === 'gmail' ? 'support@birdseed.example' : null,
      });
    }
    const data = await loadConnectorsPageData(db.db, organizationId, userId);
    const view = buildConnectorsView(data);
    expect(view.countConnected).toBe(6);
    expect(view.countTotal).toBe(6);
    expect(view.groups).toHaveLength(3);
    expect(view.groups[0]!.cards.map((card) => card.kind)).toEqual([
      'gmail',
      'slack',
      'chat_widget',
    ]);
    expect(view.groups[1]!.cards.map((card) => card.kind)).toEqual(['stripe', 'notion']);
    expect(view.groups[2]!.cards.map((card) => card.kind)).toEqual(['github']);
    const gmail = view.groups[0]!.cards[0]!;
    expect(gmail.scopeLine).toBe('support@birdseed.example / read, send');
  });

  it('shows all six cards as not connected when a workspace has no rows', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const data = await loadConnectorsPageData(db.db, org[0]!.id, userId);
    const view = buildConnectorsView(data);
    expect(view.countConnected).toBe(0);
    expect(view.groups.flatMap((group) => group.cards)).toHaveLength(6);
  });

  it('the connected Notion card shows the live last-synced time (W-55 regression)', async () => {
    // Regression: the card stayed at 'Connected Dec 9, 4:07 AM' while the
    // row's last_synced_at moved on. The scope line must carry the live
    // value, matching the row after a sync.
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const syncedAt = new Date('2026-12-09T04:12:00.000Z');
    await seedConnectorRow(db, orgId, 'notion', {
      state: 'connected',
      scopes: 'read only',
      externalAccount: '3 pages',
      lastSyncedAt: syncedAt,
    });
    const data = await loadConnectorsPageData(db.db, orgId, userId);
    expect(data.rows[0]!.lastSyncedAt).toEqual(syncedAt);
    const view = buildConnectorsView(data, new Date('2026-12-09T04:13:00.000Z'));
    const notion = view.groups[1]!.cards.find((card) => card.kind === 'notion');
    expect(notion?.scopeLine).toBe('3 pages / synced just now / read only');

    // After the fresh window the card names the sync's clock time.
    const later = buildConnectorsView(data, new Date('2026-12-09T05:13:00.000Z'));
    expect(later.groups[1]!.cards.find((card) => card.kind === 'notion')?.scopeLine).toBe(
      '3 pages / synced Dec 9, 4:12 AM / read only',
    );
  });

  it('connects Stripe with a test key and refuses a live key without recording (W-54)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const refused = await connectStripe(db.db, EMULATED_ENV, {
      organizationId: orgId,
      key: 'sk_live_123',
      connectedById: userId,
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok)
      expect(refused.reason).toBe('That Stripe account is live. Connect a test account.');
    const rows = await db.db.select().from(connector);
    expect(rows.filter((row) => row.organizationId === orgId)).toHaveLength(0);

    const ok = await connectStripe(db.db, EMULATED_ENV, {
      organizationId: orgId,
      key: 'rk_test_123',
      connectedById: userId,
    });
    expect(ok.ok).toBe(true);
    const stripe = await db.db.select().from(connector);
    const row = stripe.find(
      (candidate) => candidate.organizationId === orgId && candidate.kind === 'stripe',
    );
    expect(row?.state).toBe('connected');
    expect(row?.connectedById).toBe(userId);
  });

  it('persists the pasted restricted key so the real-mode lookup path finds and uses it (decision 0025)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const key = 'rk_test_' + crypto.randomUUID();

    // The connect flow's refusals and errors never echo the key: every
    // console line the flow writes is captured and checked below.
    const seen: string[] = [];
    const capture = (level: 'log' | 'warn' | 'error') =>
      vi
        .spyOn(console, level)
        .mockImplementation((...parts: unknown[]) => seen.push(String(parts.join(' '))));
    const spies = [capture('log'), capture('warn'), capture('error')];

    try {
      const result = await connectStripe(db.db, EMULATED_ENV, {
        organizationId: orgId,
        key,
        connectedById: userId,
      });
      expect(result.ok).toBe(true);
      expect(seen.join('\n')).not.toContain(key);

      const row = (await db.db.select().from(connector)).find(
        (candidate) => candidate.organizationId === orgId && candidate.kind === 'stripe',
      );
      // The validated key is stored encrypted and decrypted through the
      // credentials seam before the lookup uses it.
      expect(row?.state).toBe('connected');
      expect(row?.accessToken).toBeTruthy();
      expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
      expect(row?.accessToken).not.toContain(key);
      const decryptedKey = await readConnectorAccessToken(db.db, {
        organizationId: orgId,
        kind: 'stripe',
      });
      expect(decryptedKey).toBe(key);

      // The real-mode lookup path the answer pipeline builds finds the
      // credential through the seam and carries real facts from it (offline:
      // the injected fetch stands in for Stripe's charge list).
      const lookup = createConnectorLookup({
        stripeKey: decryptedKey,
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'ch_123',
                  amount: 2500,
                  status: 'succeeded',
                  description: 'Team plan — customer@example.com',
                },
              ],
            }),
            { status: 200 },
          )) as typeof fetch,
      });
      const facts = await lookup({ provider: 'stripe', query: 'customer@example.com plan' });
      expect(facts).toEqual([
        {
          provider: 'stripe',
          summary: 'charge ch_123 for $25.00, succeeded — Team plan — customer@example.com',
        },
      ]);
      // The lookup's evidence is a summary of the account, never the key.
      expect(JSON.stringify(facts)).not.toContain(key);
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }

    // A failed connect's refusal says what was wrong, never what was pasted.
    const refused = await connectStripe(db.db, EMULATED_ENV, {
      organizationId: orgId,
      key,
      connectedById: userId,
    }).catch(() => undefined);
    expect(refused === undefined || !JSON.stringify(refused).includes(key)).toBe(true);
  });

  it('connects Notion through its read-only double (W-55)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const result = await connectNotion(
      db.db,
      { appEnv: 'ci' },
      {
        organizationId: org[0]!.id,
        connectedById: userId,
      },
    );
    expect(result.ok).toBe(true);
    const rows = await db.db.select().from(connector);
    const row = rows.find(
      (candidate) => candidate.organizationId === org[0]!.id && candidate.kind === 'notion',
    );
    expect(row?.state).toBe('connected');
    expect(row?.scopes).toBe('read only');
  });

  it('connects the chat widget with a snippet key and saves sites and prompts (W-57)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const widgetKey = await connectChatWidget(db.db, {
      organizationId: orgId,
      connectedById: userId,
    });
    expect(widgetKey).toMatch(/^[0-9a-f]{32}$/);

    const saved = await saveWidgetSites(db.db, {
      organizationId: orgId,
      text: 'https://app.birdseed.example/chat\ndocs.birdseed.example\nlocalhost',
    });
    expect(saved.ok).toBe(false);

    const clean = await saveWidgetSites(db.db, {
      organizationId: orgId,
      text: 'https://app.birdseed.example/chat\ndocs.birdseed.example',
    });
    expect(clean.ok).toBe(true);
    if (clean.ok) expect(clean.notice).toBe('Saved. 2 sites can show your chat.');

    const prompts = await saveStarterPrompts(db.db, {
      organizationId: orgId,
      text: 'Where is my order?\nReset my password',
    });
    expect(prompts.ok).toBe(true);

    const tooMany = await saveStarterPrompts(db.db, {
      organizationId: orgId,
      text: '1\n2\n3\n4',
    });
    expect(tooMany.ok).toBe(false);
  });

  it('disconnect clears the connection but keeps the row (W-58)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await connectChatWidget(db.db, { organizationId: orgId, connectedById: userId });
    await saveWidgetSites(db.db, { organizationId: orgId, text: 'app.birdseed.example' });

    await disconnectConnector(db.db, { organizationId: orgId, kind: 'chat_widget' });
    const rows = await db.db.select().from(connector);
    const row = rows.find(
      (candidate) => candidate.organizationId === orgId && candidate.kind === 'chat_widget',
    );
    expect(row?.state).toBe('not_connected');
    expect(row?.widgetKey).toBeNull();
    const data = await loadConnectorsPageData(db.db, orgId, userId);
    expect(data.widgetSites).toEqual([]);
  });

  it('disconnect keeps the shared-channel map and a reconnect keeps intake flowing (W-53 walk)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    // Intake lands new conversations in the workspace's first pigeonhole.
    await db.db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId, sortOrder: 0 }))
      .returning();

    // First connect seeds the channel map (the double's channels arrive
    // through the workspace seed here).
    await db.db.insert(connector).values({
      id: 'cnx-reconnect',
      organizationId: orgId,
      kind: 'slack',
      state: 'connected',
      scopes: 'read, post',
      externalAccount: 'Bird Seed HQ',
    });
    await db.db.insert(slackChannel).values({
      id: 'slc-reconnect',
      organizationId: orgId,
      connectorId: 'cnx-reconnect',
      // Not the seed's C-fieldnote-studio: channelId is unique across all
      // workspaces and the seeded one is already taken.
      channelId: 'C-reconnect-check',
      name: '#reconnect-check',
      company: 'Fieldnote Studio',
    });

    const event = {
      channelId: 'C-reconnect-check',
      threadId: '1728732000.000100',
      author: 'Nell Abara',
      text: 'How do I invite a teammate to our workspace?',
      sentAt: '1728732000.000100',
    };
    const before = await intakeSlackMessage(db.db, event);
    expect(before).toMatchObject({ ok: true, organizationId: orgId, created: true });

    await disconnectConnector(db.db, { organizationId: orgId, kind: 'slack' });

    // The map survives the disconnect; while disconnected the event refuses
    // on the connector's state, not on a lost mapping.
    const channelsAfterDisconnect = await db.db.select().from(slackChannel);
    expect(channelsAfterDisconnect).toHaveLength(1);
    const refused = await intakeSlackMessage(db.db, event);
    expect(refused).toEqual({ ok: false, reason: 'connector_not_connected' });

    // Reconnecting (the emulated finish) re-points the map at the connected
    // connector row and intake flows again — into the same conversation.
    const reconnected = await completeSlackConnect(db.db, EMULATED_ENV, {
      organizationId: orgId,
      state: 'emulated',
      code: 'emulated',
      connectedById: userId,
      redirectUri: 'https://app.example/api/connectors/slack/callback',
    });
    expect(reconnected.ok).toBe(true);
    const slackRow = (
      await db.db
        .select()
        .from(connector)
        .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'slack')))
    )[0]!;
    expect(slackRow.state).toBe('connected');
    const channelsAfterReconnect = await db.db.select().from(slackChannel);
    expect(channelsAfterReconnect).toHaveLength(1);
    expect(channelsAfterReconnect[0]).toMatchObject({
      channelId: 'C-reconnect-check',
      connectorId: slackRow.id,
    });

    const after = await intakeSlackMessage(db.db, event);
    expect(after).toMatchObject({ ok: true, organizationId: orgId, created: false });
    if (after.ok) {
      expect(after.conversationId).toBe(before.ok ? before.conversationId : '');
    }
  });

  it('a first-ever Slack connect through the emulated finish seeds nothing and still connects', async () => {
    // The emulated double's channels arrive through the workspace seed,
    // not the connect flow; a fresh workspace that connects through the
    // UI gets a connected card with an empty map until its seed lands.
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const result = await completeSlackConnect(db.db, EMULATED_ENV, {
      organizationId: orgId,
      state: 'emulated',
      code: 'emulated',
      connectedById: userId,
      redirectUri: 'https://app.example/api/connectors/slack/callback',
    });
    expect(result.ok).toBe(true);
    const rows = await db.db.select().from(connector);
    const slack = rows.find(
      (candidate) => candidate.organizationId === orgId && candidate.kind === 'slack',
    );
    expect(slack?.state).toBe('connected');
    // Scoped to this workspace: the file's shared test database holds other
    // tests' channel rows.
    const channels = await db.db
      .select()
      .from(slackChannel)
      .where(eq(slackChannel.organizationId, orgId));
    expect(channels).toHaveLength(0);
  });

  it('the Slack card reads the connector record: disconnect drops the count and keeps past conversations, reconnect restores (OD12-5)', async () => {
    // The record-driven-state walk: the card's words come from the connector
    // row, never from seed data. Disconnect → Not connected, count drops,
    // past conversations stay; reconnect restores the Connected state.
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await db.db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId, sortOrder: 0 }))
      .returning();

    // A connected Slack row holding a (test) bot token — the shape a real
    // OAuth finish writes — and the channel map entry intake routes on.
    await db.db.insert(connector).values({
      id: 'cnx-od12-state',
      organizationId: orgId,
      kind: 'slack',
      state: 'connected',
      scopes: 'read, post',
      externalAccount: 'Bird Seed HQ',
      accessToken: 'xoxb-od12-test-token',
      connectedById: userId,
      createdAt: new Date('2026-12-10T06:00:00.000Z'),
    });
    await db.db.insert(slackChannel).values({
      id: 'slc-od12-state',
      organizationId: orgId,
      connectorId: 'cnx-od12-state',
      channelId: 'C-od12-state',
      name: 'od12-state',
      company: 'Fieldnote Studio',
    });

    // A past conversation arrived through the channel before the walk.
    const past = await intakeSlackMessage(db.db, {
      channelId: 'C-od12-state',
      threadId: '1779000000.000100',
      author: 'Nell Abara',
      text: 'od12-state: how do I reset my password?',
      sentAt: '1779000000.000100',
    });
    expect(past).toMatchObject({ ok: true, created: true });

    const connectedData = await loadConnectorsPageData(db.db, orgId, userId);
    const connectedView = buildConnectorsView(connectedData);
    const connectedCard = connectedView.groups
      .flatMap((group) => group.cards)
      .find((card) => card.kind === 'slack');
    expect(connectedCard?.state).toBe('connected');
    expect(connectedView.countConnected).toBe(1);

    // DB probe: the state the card renders is the row's, not a seed's.
    const probeBefore = (
      await db.db
        .select()
        .from(connector)
        .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'slack')))
    )[0]!;
    expect(probeBefore).toMatchObject({
      state: 'connected',
      externalAccount: 'Bird Seed HQ',
      accessToken: 'xoxb-od12-test-token',
    });

    await disconnectConnector(db.db, { organizationId: orgId, kind: 'slack' });

    const disconnectedData = await loadConnectorsPageData(db.db, orgId, userId);
    const disconnectedView = buildConnectorsView(disconnectedData);
    const disconnectedCard = disconnectedView.groups
      .flatMap((group) => group.cards)
      .find((card) => card.kind === 'slack');
    // The exact words: Not connected, in the neutral tone.
    expect(disconnectedCard?.state).toBe('not_connected');
    expect(stateChip(disconnectedCard!.state)).toEqual({ label: 'Not connected', tone: 'neutral' });
    // The count drops with the card.
    expect(disconnectedView.countConnected).toBe(0);
    // Past conversations stay.
    const conversationsAfterDisconnect = await db.db
      .select()
      .from(conversation)
      .where(eq(conversation.organizationId, orgId));
    expect(conversationsAfterDisconnect).toHaveLength(1);

    const probeAfter = (
      await db.db
        .select()
        .from(connector)
        .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'slack')))
    )[0]!;
    expect(probeAfter.state).toBe('not_connected');
    expect(probeAfter.accessToken).toBeNull();

    // Reconnecting restores the connected state from a fresh record.
    const reconnected = await completeSlackConnect(db.db, EMULATED_ENV, {
      organizationId: orgId,
      state: 'emulated',
      code: 'emulated',
      connectedById: userId,
      redirectUri: 'https://app.example/api/connectors/slack/callback',
    });
    expect(reconnected.ok).toBe(true);
    const restoredData = await loadConnectorsPageData(db.db, orgId, userId);
    const restoredView = buildConnectorsView(restoredData);
    const restoredCard = restoredView.groups
      .flatMap((group) => group.cards)
      .find((card) => card.kind === 'slack');
    expect(restoredCard?.state).toBe('connected');
    expect(restoredView.countConnected).toBe(1);
    const conversationsAfterReconnect = await db.db
      .select()
      .from(conversation)
      .where(eq(conversation.organizationId, orgId));
    expect(conversationsAfterReconnect).toHaveLength(1);
  });

  it('a revoked provider shows needs attention (W-59)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await seedConnectorRow(db, orgId, 'stripe', { state: 'connected' });
    await markConnectorNeedsAttention(db.db, { organizationId: orgId, kind: 'stripe' });
    const data = await loadConnectorsPageData(db.db, orgId, userId);
    const view = buildConnectorsView(data);
    const stripe = view.groups[1]!.cards.find((card) => card.kind === 'stripe');
    expect(stripe?.state).toBe('needs_attention');
  });

  it('an adapter fault mid-flow flips a connected card to needs attention (W-59)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    // The state means "we had access and lost it": seed Stripe and Notion
    // connected, then arm a checker fault against Stripe's adapter.
    await seedConnectorRow(db, orgId, 'stripe', { state: 'connected' });
    await seedConnectorRow(db, orgId, 'notion', { state: 'connected' });
    armConnectorFault('stripe', 'revoked');
    try {
      const result = await connectStripe(db.db, EMULATED_ENV, {
        organizationId: orgId,
        key: 'rk_test_123',
        connectedById: userId,
      });
      expect(result.ok).toBe(false);

      const rows = await db.db.select().from(connector);
      const stripe = rows.find(
        (candidate) => candidate.organizationId === orgId && candidate.kind === 'stripe',
      );
      expect(stripe?.state).toBe('needs_attention');

      // The card carries the state with its prototype words, and the count drops.
      const data = await loadConnectorsPageData(db.db, orgId, userId);
      const view = buildConnectorsView(data);
      expect(view.countConnected).toBe(1);
      expect(view.countTotal).toBe(6);
      const card = view.groups[1]!.cards.find((candidate) => candidate.kind === 'stripe');
      expect(card?.state).toBe('needs_attention');
      expect(needsAttentionLine('stripe')).toBe(
        'Access was revoked in Stripe / nothing is read until you connect again',
      );

      // Notion keeps its connection: the fault was scoped to Stripe.
      const notion = rows.find(
        (candidate) => candidate.organizationId === orgId && candidate.kind === 'notion',
      );
      expect(notion?.state).toBe('connected');
    } finally {
      resetConnectorFault();
    }

    // After the reset the next connect succeeds and recovers the card.
    const recovered = await connectStripe(db.db, EMULATED_ENV, {
      organizationId: orgId,
      key: 'rk_test_123',
      connectedById: userId,
    });
    expect(recovered.ok).toBe(true);
    const rows = await db.db.select().from(connector);
    const stripe = rows.find(
      (candidate) => candidate.organizationId === orgId && candidate.kind === 'stripe',
    );
    expect(stripe?.state).toBe('connected');
  });

  it('an adapter fault on a first-ever connect reports the error without creating a row (W-59)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    armConnectorFault('notion', 'down', 'Notion is down for maintenance.');
    try {
      const result = await connectNotion(
        db.db,
        { appEnv: 'ci' },
        {
          organizationId: orgId,
          connectedById: userId,
        },
      );
      expect(result.ok).toBe(false);
      const rows = await db.db.select().from(connector);
      expect(rows.filter((candidate) => candidate.organizationId === orgId)).toHaveLength(0);
    } finally {
      resetConnectorFault();
    }
  });

  it('the nest counts real votes, one per person, and marks my own (CK-3)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    const other = await db.db.insert(user).values(buildUser()).returning();
    const otherId = other[0]!.id;

    // Nobody has voted: every count is zero, and nothing invents a number.
    const before = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, userId));
    expect(before.nest.map((item) => item.votes)).toEqual([0, 0, 0, 0]);
    expect(before.nest.every((item) => !item.votedByMe)).toBe(true);

    // One vote per person per connector: a second vote by the same person
    // is a no-op (the unique index), not a second count.
    expect(await addConnectorVote(db.db, { personId: userId, connectorKey: 'jira' })).toBe(true);
    expect(await addConnectorVote(db.db, { personId: userId, connectorKey: 'jira' })).toBe(false);
    expect(await addConnectorVote(db.db, { personId: otherId, connectorKey: 'jira' })).toBe(true);

    const after = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, userId));
    const jira = after.nest.find((item) => item.key === 'jira');
    expect(jira?.votes).toBe(2);
    expect(jira?.votedByMe).toBe(true);
    expect(after.nest.find((item) => item.key === 'pagerduty')?.votes).toBe(0);

    // The other person's view marks their own vote, not mine.
    const theirs = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, otherId));
    expect(theirs.nest.find((item) => item.key === 'jira')?.votedByMe).toBe(true);
    expect(theirs.nest.find((item) => item.key === 'pagerduty')?.votedByMe).toBe(false);
  });

  /**
   * The owner's live report (AL-12/task item 4, Dec 10): a workspace whose
   * Gmail genuinely works — the sync sweep reads its mailbox every minute —
   * showed Gmail as NOT connected on the Connectors page. The page and the
   * sync read the same connector table, so a card that says Connected must
   * be backed by exactly the row the sync's predicate would select: kind
   * gmail, state connected, an access token present. A connected row with
   * no token is the lie that report describes — sync never picks it, the
   * card still said Connected. The page now tells the truth from the sync's
   * own source: such a row renders as Needs attention (the credential is
   * gone, not the connection), never as a false Connected.
   */
  it('a connected Gmail row without a token is Needs attention, never a false Connected (item 4)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    // The lie: state says connected, but the token the sync selects on is
    // gone — and the connect-time lastSyncedAt a real consent writes is
    // present, so this is a lost credential, not a demo display row.
    await seedConnectorRow(db, orgId, 'gmail', {
      state: 'connected',
      scopes: null,
      lastSyncedAt: new Date('2026-12-09T08:00:00.000Z'),
    });
    const data = await loadConnectorsPageData(db.db, orgId, userId);
    // The page passes isDeployedEnv(appEnv); these pass the flag directly
    // because CI's own appEnv resolves emulated.
    const gmail = buildConnectorsView(data, new Date(), true)
      .groups.flatMap((group) => group.cards)
      .find((card) => card.kind === 'gmail');
    expect(gmail?.state).toBe('needs_attention');

    // And the truth: the same row with a token renders Connected.
    await db.db
      .update(connector)
      .set({ accessToken: 'stored-token' })
      .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'gmail')));
    const fixed = await loadConnectorsPageData(db.db, orgId, userId);
    const gmailFixed = buildConnectorsView(fixed, new Date(), true)
      .groups.flatMap((group) => group.cards)
      .find((card) => card.kind === 'gmail');
    expect(gmailFixed?.state).toBe('connected');
  });

  it('the demo display row (no token, no lastSyncedAt) stays Connected in deployed mode (item 4)', async () => {
    // The reseed's tokenless Gmail row is a display row: sync never selects
    // it and never throws on it. In CI the page shows CI rows as they are;
    // the demotion is a deployed-mode rule, so this row stays Connected.
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await seedConnectorRow(db, orgId, 'gmail', { state: 'connected' });
    const data = await loadConnectorsPageData(db.db, orgId, userId);
    const gmail = buildConnectorsView(data, new Date(), true)
      .groups.flatMap((group) => group.cards)
      .find((card) => card.kind === 'gmail');
    expect(gmail?.state).toBe('connected');
  });

  it('the changelog vote line stays honest when the database cannot answer (CK-3)', async () => {
    // The public changelog prerenders, and the build has no database: a
    // failed read must render the same no-votes line as zero rows, never a
    // number nothing backs. The five-minute revalidate pass swaps in the
    // real counts once a database can answer.
    const unreachable = {
      select: () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    } as unknown as AnyDb;
    await expect(loadNestLeaderLine(unreachable)).resolves.toBe(
      'No votes yet. The most wanted one ships next — vote from the Connectors page in your workspace.',
    );
  });

  it('the sidebar count and the page count are the same number (CK-8)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await seedConnectorRow(db, orgId, 'gmail', { state: 'connected' });
    await seedConnectorRow(db, orgId, 'chat_widget', { state: 'connected' });
    await seedConnectorRow(db, orgId, 'stripe', { state: 'needs_attention' });

    const counted = await countConnectors(db.db, orgId);
    const view = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, userId));
    // The denominator is the page's six, not the saved rows (a naive count
    // read "1 of 1"); the connected figure counts the same rows the page
    // marks Connected.
    expect(counted).toEqual({ connected: 2, total: 6 });
    expect(counted.connected).toBe(view.countConnected);
    expect(counted.total).toBe(view.countTotal);

    // A fresh workspace with no rows still reads the page's denominator.
    const fresh = await db.db.insert(organization).values(buildOrganization()).returning();
    expect(await countConnectors(db.db, fresh[0]!.id)).toEqual({ connected: 0, total: 6 });
  });

  it('the widget card names the workspace’s real sites, honestly empty ones (CK-3)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await connectChatWidget(db.db, { organizationId: orgId, connectedById: userId });
    await saveWidgetSites(db.db, {
      organizationId: orgId,
      text: 'app.birdseed.example\ndocs.birdseed.example',
    });

    const withSites = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, userId));
    const widget = withSites.groups[0]!.cards.find((card) => card.kind === 'chat_widget');
    expect(widget?.scopeLine).toBe('2 sites: app.birdseed.example, docs.birdseed.example');

    // An empty allow-list refuses every visitor, so the card says the chat
    // is closed — it never displays invented sites.
    await saveWidgetSites(db.db, { organizationId: orgId, text: '' });
    const withoutSites = buildConnectorsView(await loadConnectorsPageData(db.db, orgId, userId));
    const closed = withoutSites.groups[0]!.cards.find((card) => card.kind === 'chat_widget');
    expect(closed?.scopeLine).toBe('No allowed sites — no site can show the chat yet.');
  });
});
