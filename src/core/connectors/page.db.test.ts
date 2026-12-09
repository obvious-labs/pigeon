import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  connectChatWidget,
  connectStripe,
  connectNotion,
  disconnectConnector,
  markConnectorNeedsAttention,
  saveStarterPrompts,
  saveWidgetSites,
} from './connect';
import { needsAttentionLine } from './copy';
import { armConnectorFault, resetConnectorFault } from '@/test-support/connector-faults';
import { loadConnectorsPageData } from './page';
import { buildConnectorsView } from './view';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

const EMULATED_ENV = { appEnv: 'ci' } as Pick<Env, 'appEnv'>;

const ALL_KINDS = ['gmail', 'slack', 'chat_widget', 'stripe', 'notion', 'github'] as const;

async function seedConnectorRow(
  db: TestDb,
  organizationId: string,
  kind: string,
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
    const data = await loadConnectorsPageData(db.db, organizationId);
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
    const data = await loadConnectorsPageData(db.db, org[0]!.id);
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
    const data = await loadConnectorsPageData(db.db, orgId);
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

  it('connects Notion through its read-only double (W-55)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const result = await connectNotion(db.db, {
      organizationId: org[0]!.id,
      connectedById: userId,
    });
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
    const data = await loadConnectorsPageData(db.db, orgId);
    expect(data.widgetSites).toEqual([]);
  });

  it('a revoked provider shows needs attention (W-59)', async () => {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const orgId = org[0]!.id;
    await seedConnectorRow(db, orgId, 'stripe', { state: 'connected' });
    await markConnectorNeedsAttention(db.db, { organizationId: orgId, kind: 'stripe' });
    const data = await loadConnectorsPageData(db.db, orgId);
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
      const data = await loadConnectorsPageData(db.db, orgId);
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
      const result = await connectNotion(db.db, {
        organizationId: orgId,
        connectedById: userId,
      });
      expect(result.ok).toBe(false);
      const rows = await db.db.select().from(connector);
      expect(rows.filter((candidate) => candidate.organizationId === orgId)).toHaveLength(0);
    } finally {
      resetConnectorFault();
    }
  });
});
