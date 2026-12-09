/**
 * Loading the connectors page (W-50): the six connector rows, the Slack
 * channel names, the widget sites and the starter prompts. Read only;
 * every mutation lives in ./connect.
 */
import type { PageDataInput, ConnectorRowInput } from './view';
import {
  listConnectorsForPage,
  listSlackChannelNames,
  listWidgetSiteOrigins,
} from '@/data-access/connectors';
import type { AnyDb } from '@/data-access/types';
import { getOrganization } from '@/data-access/workspace';

/**
 * The page's data. When a workspace's rows have not been seeded yet, the
 * view still renders all six cards, so the loader fills missing kinds with
 * a not-connected default.
 */
export async function loadConnectorsPageData(
  db: AnyDb,
  organizationId: string,
): Promise<PageDataInput> {
  const rows = await listConnectorsForPage(db, organizationId);

  const channels = await listSlackChannelNames(db, organizationId);

  const sites = await listWidgetSiteOrigins(db, organizationId);

  const widgetRow = rows.find((row) => row.kind === 'chat_widget');
  const starterPrompts = (widgetRow?.starterPrompts ?? []) as string[];

  const rowInputs: ConnectorRowInput[] = rows.map((row) => ({
    kind: row.kind,
    state: row.state,
    scopes: row.scopes,
    externalAccount: row.externalAccount,
    connectedByName: row.connectedByName ?? null,
    createdAt: row.createdAt ?? null,
    lastSyncedAt: row.lastSyncedAt ?? null,
  }));

  return {
    rows: rowInputs,
    slackChannelNames: channels,
    widgetSites: sites,
    widgetKey: widgetRow?.widgetKey ?? null,
    starterPrompts,
    notice: null,
  };
}

/** The workspace's support address, for the Gmail consent start (W-52). */
export async function loadSupportAddress(db: AnyDb, organizationId: string): Promise<string> {
  const org = await getOrganization(db, organizationId);
  return org?.supportAddress?.trim() ?? '';
}
