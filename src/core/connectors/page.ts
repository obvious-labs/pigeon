/**
 * Loading the connectors page (W-50): the six connector rows, the Slack
 * channel names, the widget sites and the starter prompts. Read only;
 * every mutation lives in ./connect.
 */
import type { PageDataInput, ConnectorRowInput } from './view';
import { NEST_ITEMS, nestLeaderLine } from './copy';
import { resolveAdapterMode } from '@/integrations/modes';
import {
  countConnectorVotes,
  listConnectorsForPage,
  listPersonConnectorVotes,
  listSlackChannelNames,
  listWidgetSiteOrigins,
} from '@/data-access/connectors';
import type { AnyDb } from '@/data-access/types';
import { getOrganization } from '@/data-access/workspace';

/**
 * The page's data. When a workspace's rows have not been seeded yet, the
 * view still renders all six cards, so the loader fills missing kinds with
 * a not-connected default. `personId` is the signed-in person: their spent
 * votes mark the nest's buttons (CK-3).
 */
export async function loadConnectorsPageData(
  db: AnyDb,
  organizationId: string,
  personId: string,
): Promise<PageDataInput> {
  const rows = await listConnectorsForPage(db, organizationId);

  const channels = await listSlackChannelNames(db, organizationId);

  const sites = await listWidgetSiteOrigins(db, organizationId);

  const [nestVotes, myNestVotes] = await Promise.all([
    countConnectorVotes(db),
    listPersonConnectorVotes(db, personId),
  ]);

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
    // Item 4: token presence rides as a boolean, never the credential.
    hasAccessToken: row.hasAccessToken,
  }));

  return {
    rows: rowInputs,
    slackChannelNames: channels,
    widgetSites: sites,
    widgetKey: widgetRow?.widgetKey ?? null,
    starterPrompts,
    nestVotes,
    myNestVotes,
    notice: null,
  };
}

/**
 * The changelog's "Next up" line from the real vote rows (CK-3): who is
 * ahead, a tie, or an honest no-votes-yet line. The public changelog page
 * composes its words here so the pure line and its test stay one source.
 * The page prerenders, and the build has no database: a failed read renders
 * the same honest no-votes line as zero rows — never a number nothing
 * backs — and the five-minute revalidate pass swaps in the real counts.
 */
export async function loadNestLeaderLine(db: AnyDb): Promise<string> {
  let votes: Record<string, number>;
  try {
    votes = await countConnectorVotes(db);
  } catch (error) {
    console.error('changelog vote read failed; rendering the no-votes line', error);
    votes = {};
  }
  return nestLeaderLine(
    NEST_ITEMS.map((item) => ({ name: item.name, votes: votes[item.key] ?? 0 })),
  );
}

/** The workspace's support address, for the Gmail consent start (W-52). */
export async function loadSupportAddress(db: AnyDb, organizationId: string): Promise<string> {
  const org = await getOrganization(db, organizationId);
  return org?.supportAddress?.trim() ?? '';
}
