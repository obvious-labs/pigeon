/**
 * Loading the connectors page (W-50): the six connector rows, the Slack
 * channel names, the widget sites and the starter prompts. Read only;
 * every mutation lives in ./connect.
 */
import { asc, eq } from 'drizzle-orm';

import { chatWidgetSite, connector, organization, slackChannel, user } from '@/db/schema';
import type { AnyDb } from '@/data-access/types';

import type { PageDataInput, ConnectorRowInput } from './view';
import type { ConnectorKind } from './copy';

/**
 * The page's data. When a workspace's rows have not been seeded yet, the
 * view still renders all six cards, so the loader fills missing kinds with
 * a not-connected default.
 */
export async function loadConnectorsPageData(db: AnyDb, organizationId: string): Promise<PageDataInput> {
  const rows = await db
    .select({
      kind: connector.kind,
      state: connector.state,
      scopes: connector.scopes,
      externalAccount: connector.externalAccount,
      widgetKey: connector.widgetKey,
      starterPrompts: connector.starterPrompts,
      connectedByName: user.name,
      createdAt: connector.createdAt,
    })
    .from(connector)
    .leftJoin(user, eq(user.id, connector.connectedById))
    .where(eq(connector.organizationId, organizationId))
    .orderBy(asc(connector.kind));

  const channels = await db
    .select({ name: slackChannel.name })
    .from(slackChannel)
    .where(eq(slackChannel.organizationId, organizationId))
    .orderBy(asc(slackChannel.name));

  const sites = await db
    .select({ origin: chatWidgetSite.origin })
    .from(chatWidgetSite)
    .where(eq(chatWidgetSite.organizationId, organizationId))
    .orderBy(asc(chatWidgetSite.origin));

  const widgetRow = rows.find((row) => row.kind === 'chat_widget');
  const starterPrompts = (widgetRow?.starterPrompts ?? []) as string[];

  const rowInputs: ConnectorRowInput[] = rows.map((row) => ({
    kind: row.kind,
    state: row.state,
    scopes: row.scopes,
    externalAccount: row.externalAccount,
    connectedByName: row.connectedByName ?? null,
    createdAt: row.createdAt ?? null,
  }));

  return {
    rows: rowInputs,
    slackChannelNames: channels.map((channel) => channel.name),
    widgetSites: sites.map((site) => site.origin),
    widgetKey: widgetRow?.widgetKey ?? null,
    starterPrompts,
    notice: null,
  };
}

/** The workspace's support address, for the Gmail consent start (W-52). */
export async function loadSupportAddress(db: AnyDb, organizationId: string): Promise<string> {
  const org = await db
    .select({ supportAddress: organization.supportAddress })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return org[0]?.supportAddress?.trim() ?? '';
}

/** The kinds a workspace is missing rows for; the page still shows them. */
export function missingKinds(rows: readonly ConnectorRowInput[]): readonly ConnectorKind[] {
  const present = new Set(rows.map((row) => row.kind));
  return ['gmail', 'slack', 'chat_widget', 'stripe', 'notion', 'github'].filter(
    (kind) => !present.has(kind),
  ) as ConnectorKind[];
}
