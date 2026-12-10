/**
 * Connector-table data access: the reads and writes the connectors page
 * loader (core/connectors/page) and the connect flows (core/connectors/
 * connect) are built from (OD4-11). Every function takes `organizationId`
 * and filters on it — scope by construction (AGENTS.md). The connect-flow
 * upsert stamps `lastSyncedAt` at write time, exactly as the moved helper
 * did; the state words are the row's own.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { ConnectorKind } from '@/core/shared/enums';
import { chatWidgetSite, connector, connectorVote, slackChannel, user } from '@/db/schema';
import type { AnyDb } from './types';

/** One connector row as the page draws it, with the connected person's name. */
export type ConnectorPageRow = {
  kind: typeof connector.$inferSelect.kind;
  state: typeof connector.$inferSelect.state;
  scopes: typeof connector.$inferSelect.scopes;
  externalAccount: typeof connector.$inferSelect.externalAccount;
  widgetKey: typeof connector.$inferSelect.widgetKey;
  starterPrompts: typeof connector.$inferSelect.starterPrompts;
  connectedByName: string | null;
  createdAt: Date | null;
  lastSyncedAt: Date | null;
  /** Whether the row holds an access token — never the token itself (item 4:
   * the sync's predicate selects connected rows WITH one; the page's
   * connected claim must be backed by the same thing). */
  hasAccessToken: boolean;
};

/** The workspace's connector rows, oldest-kind first, with who connected each. */
export async function listConnectorsForPage(
  db: AnyDb,
  organizationId: string,
): Promise<ConnectorPageRow[]> {
  return db
    .select({
      kind: connector.kind,
      state: connector.state,
      scopes: connector.scopes,
      externalAccount: connector.externalAccount,
      widgetKey: connector.widgetKey,
      starterPrompts: connector.starterPrompts,
      connectedByName: user.name,
      createdAt: connector.createdAt,
      lastSyncedAt: connector.lastSyncedAt,
      hasAccessToken: sql<boolean>`(${connector.accessToken} is not null)`,
    })
    .from(connector)
    .leftJoin(user, eq(user.id, connector.connectedById))
    .where(eq(connector.organizationId, organizationId))
    .orderBy(asc(connector.kind));
}

/** The workspace's Slack channel names, alphabetical. */
export async function listSlackChannelNames(db: AnyDb, organizationId: string): Promise<string[]> {
  const rows = await db
    .select({ name: slackChannel.name })
    .from(slackChannel)
    .where(eq(slackChannel.organizationId, organizationId))
    .orderBy(asc(slackChannel.name));
  return rows.map((row) => row.name);
}

/** The origins on the workspace's chat-widget allow-list, alphabetical. */
export async function listWidgetSiteOrigins(db: AnyDb, organizationId: string): Promise<string[]> {
  const rows = await db
    .select({ origin: chatWidgetSite.origin })
    .from(chatWidgetSite)
    .where(eq(chatWidgetSite.organizationId, organizationId))
    .orderBy(asc(chatWidgetSite.origin));
  return rows.map((row) => row.origin);
}

/** The connection values a connect flow records on the row. */
export type ConnectorConnectionValues = {
  state: string;
  scopes?: string | null;
  externalAccount?: string | null;
  accessToken?: string | null;
  widgetKey?: string | null;
  connectedById?: string | null;
};

/**
 * The connect flow's upsert: the row is written whole, and a reconnect
 * replaces every stored field — a stale token or scope from the last
 * connection must not survive a fresh one.
 */
export async function upsertConnectedConnector(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
  values: ConnectorConnectionValues,
): Promise<void> {
  await db
    .insert(connector)
    .values({
      id: randomUUID(),
      organizationId,
      kind,
      state: values.state,
      scopes: values.scopes ?? null,
      externalAccount: values.externalAccount ?? null,
      accessToken: values.accessToken ?? null,
      widgetKey: values.widgetKey ?? null,
      connectedById: values.connectedById ?? null,
      lastSyncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [connector.organizationId, connector.kind],
      set: {
        state: values.state,
        scopes: values.scopes ?? null,
        externalAccount: values.externalAccount ?? null,
        accessToken: values.accessToken ?? null,
        widgetKey: values.widgetKey ?? null,
        connectedById: values.connectedById ?? null,
        lastSyncedAt: new Date(),
      },
    });
}

/** The workspace's connector row of one kind, undefined when never connected. */
export async function getConnectorIdByKind(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<string | undefined> {
  const rows = await db
    .select({ id: connector.id })
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, kind)))
    .limit(1);
  return rows[0]?.id;
}

/**
 * The shared-channel map is routing configuration, not evidence of the
 * connection: reconnecting keeps it and re-points the surviving rows at
 * the fresh connector row. Channels the adapter reports now are seeded
 * for a first-ever connect. The re-point and the seed inserts commit
 * together (W-53): a crash between them would leave intake reading half
 * a routing map.
 */
export async function repointSlackChannels(
  db: AnyDb,
  input: {
    organizationId: string;
    connectorId: string;
    channels: { channelId: string; name: string }[];
  },
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(slackChannel)
      .set({ connectorId: input.connectorId })
      .where(eq(slackChannel.organizationId, input.organizationId));
    for (const channel of input.channels) {
      await tx
        .insert(slackChannel)
        .values({
          id: randomUUID(),
          connectorId: input.connectorId,
          organizationId: input.organizationId,
          ...channel,
        })
        .onConflictDoNothing();
    }
  });
}

/**
 * Every connected Slack connector across workspaces, with its token
 * (Sa6qoabJ): the join handler probes these tokens with conversations.info
 * to arbitrate which workspace a newly joined channel belongs to. Like the
 * channel map itself, this lookup is unscoped by necessity — a Slack event
 * names a channel, not a workspace — and reads only connector rows.
 */
export async function listConnectedSlackConnectors(
  db: AnyDb,
): Promise<{ id: string; organizationId: string; accessToken: string | null }[]> {
  return db
    .select({
      id: connector.id,
      organizationId: connector.organizationId,
      accessToken: connector.accessToken,
    })
    .from(connector)
    .where(and(eq(connector.kind, 'slack'), eq(connector.state, 'connected')));
}

/** The allow-list rows of one connector, gone (W-57's wholesale replace reads through it). */
export async function deleteWidgetSites(db: AnyDb, connectorId: string): Promise<void> {
  await db.delete(chatWidgetSite).where(eq(chatWidgetSite.connectorId, connectorId));
}

/**
 * W-57: the sites are replaced wholesale — the delete and the reinserts
 * commit together, so a crash can never leave the widget with no allow
 * list (a visitor mid-chat would be locked out).
 */
export async function replaceWidgetSites(
  db: AnyDb,
  input: { organizationId: string; connectorId: string; origins: string[] },
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(chatWidgetSite).where(eq(chatWidgetSite.connectorId, input.connectorId));
    for (const origin of input.origins) {
      await tx
        .insert(chatWidgetSite)
        .values({
          id: randomUUID(),
          connectorId: input.connectorId,
          organizationId: input.organizationId,
          origin,
        })
        .onConflictDoNothing();
    }
  });
}

/**
 * W-58: disconnected. The connection's credentials go — the state, the
 * scopes, the external account, the token, the widget key and the sync
 * stamp all clear; the row itself stays so the routing map survives.
 */
export async function resetConnectorToDisconnected(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<void> {
  await db
    .update(connector)
    .set({
      state: 'not_connected',
      scopes: null,
      externalAccount: null,
      accessToken: null,
      widgetKey: null,
      connectedById: null,
      lastSyncedAt: null,
    })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, kind)));
}

/** W-59: the provider stopped accepting. Nothing is read until connected again. */
export async function markConnectorNeedsAttention(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<void> {
  await db
    .update(connector)
    .set({ state: 'needs_attention' })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, kind)));
}

/** W-57: the widget's starter prompts, already parsed and capped. */
export async function setConnectorStarterPrompts(
  db: AnyDb,
  organizationId: string,
  prompts: readonly string[],
): Promise<void> {
  await db
    .update(connector)
    .set({ starterPrompts: [...prompts] })
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'chat_widget')));
}

/**
 * Connector votes (CK-3): the numbers the nest and the changelog display.
 * Deliberately not organization-scoped — a vote is a person's demand for a
 * connector, and the counts every screen shows are global. The unique index
 * on (person, connector) makes a second vote by the same person a no-op.
 */

/** Cast the person's one vote for a nest connector; false when they had already voted. */
export async function addConnectorVote(
  db: AnyDb,
  input: { personId: string; connectorKey: string },
): Promise<boolean> {
  const inserted = await db
    .insert(connectorVote)
    .values({ id: randomUUID(), connectorKey: input.connectorKey, personId: input.personId })
    .onConflictDoNothing()
    .returning();
  return inserted.length > 0;
}

/** Global vote counts by nest connector key. */
export async function countConnectorVotes(db: AnyDb): Promise<Record<string, number>> {
  const rows = await db
    .select({ key: connectorVote.connectorKey, n: sql<number>`count(*)::int` })
    .from(connectorVote)
    .groupBy(connectorVote.connectorKey);
  return Object.fromEntries(rows.map((row) => [row.key, row.n]));
}

/** The nest connector keys the person has voted for. */
export async function listPersonConnectorVotes(db: AnyDb, personId: string): Promise<string[]> {
  const rows = await db
    .select({ key: connectorVote.connectorKey })
    .from(connectorVote)
    .where(eq(connectorVote.personId, personId));
  return rows.map((row) => row.key);
}
