/**
 * The connectors page's view model (W-50): the pure shape the screen
 * renders. Rows and dialogs derive entirely from this, so the Q-bar and
 * unit tests can judge every word without a database.
 */
import type { ConnectorKind, ConnectorCardState } from './copy';
import { CONNECTOR_NAMES } from './copy';

export interface ConnectorCardVm {
  kind: ConnectorKind;
  name: string;
  state: ConnectorCardState;
  /** The card's scope line when connected, e.g. "support@birdseed.example / read, send" (W-51). */
  scopeLine: string | null;
  /** "Connected Sep 14, 9:05 AM by Wren." when connected. */
  connectedMeta: string | null;
  /** The channel names behind Slack's manage dialog. */
  channelNames: readonly string[];
  /** The snippet key, for the chat widget's manage dialog (W-57). */
  widgetKey: string | null;
  widgetSites: readonly string[];
  starterPrompts: readonly string[];
}

export interface ConnectorGroupVm {
  title: string;
  blurb: string;
  cards: readonly ConnectorCardVm[];
}

export interface ConnectorsView {
  countConnected: number;
  countTotal: number;
  notice: string | null;
  groups: readonly ConnectorGroupVm[];
}

export interface ConnectorRowInput {
  kind: string;
  state: string;
  scopes: string | null;
  externalAccount: string | null;
  connectedByName: string | null;
  createdAt: Date | null;
}

export interface PageDataInput {
  rows: readonly ConnectorRowInput[];
  slackChannelNames: readonly string[];
  widgetSites: readonly string[];
  widgetKey: string | null;
  starterPrompts: readonly string[];
  notice: string | null;
}

/** The date words of "Connected Sep 14, 9:05 AM by Wren." */
export function formatConnectedAt(date: Date): string {
  const month = date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const day = date.toLocaleString('en-US', { day: 'numeric', timeZone: 'UTC' });
  const time = date.toLocaleString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
  return `${month} ${day}, ${time}`;
}

/**
 * The connected scope line (W-51), the way each card words it:
 * "support@birdseed.example / read, send", "142 pages / synced just now /
 * read only", "Installed on app and docs / 2 sites".
 */
export function connectedScopeLine(row: ConnectorRowInput, widgetSiteCount: number): string | null {
  const account = row.externalAccount;
  const scopes = row.scopes;
  if (row.kind === 'chat_widget') {
    const sites = `${widgetSiteCount} ${widgetSiteCount === 1 ? 'site' : 'sites'}`;
    return account ? `${account} / ${sites}` : `Installed on app and docs / ${sites}`;
  }
  if (account && scopes) return `${account} / ${scopes}`;
  return account ?? scopes;
}

/** The "Connected … by …." meta line, or null when the row is not connected. */
export function connectedMetaLine(row: ConnectorRowInput): string | null {
  if (row.state !== 'connected' || row.createdAt === null) return null;
  const name = row.connectedByName ?? 'a workspace member';
  return `Connected ${formatConnectedAt(row.createdAt)} by ${name}.`;
}

function stateFor(row: ConnectorRowInput): ConnectorCardState {
  if (row.state === 'connected') return 'connected';
  if (row.state === 'needs_attention') return 'needs_attention';
  if (row.state === 'refused') return 'refused';
  return 'not_connected';
}

function cardFor(
  row: ConnectorRowInput,
  widgetSiteCount: number,
  widgetKey: string | null,
  widgetSites: readonly string[],
  channelNames: readonly string[],
  starterPrompts: readonly string[],
): ConnectorCardVm {
  const kind = row.kind as ConnectorKind;
  const isWidget = kind === 'chat_widget';
  return {
    kind,
    name: CONNECTOR_NAMES[kind] ?? row.kind,
    state: stateFor(row),
    scopeLine: row.state === 'connected' ? connectedScopeLine(row, widgetSiteCount) : null,
    connectedMeta: connectedMetaLine(row),
    channelNames: kind === 'slack' ? channelNames : [],
    widgetKey: isWidget ? widgetKey : null,
    widgetSites: isWidget ? widgetSites : [],
    starterPrompts: isWidget ? starterPrompts : [],
  };
}

const GROUP_ORDER: readonly { title: string; blurb: string; kinds: readonly ConnectorKind[] }[] = [
  {
    title: 'Incoming messages',
    blurb: 'The ways customers reach you.',
    kinds: ['gmail', 'slack', 'chat_widget'],
  },
  {
    title: 'Context for replies',
    blurb: 'The facts Ami checks before writing a word.',
    kinds: ['stripe', 'notion'],
  },
  {
    title: 'Issue tracking',
    blurb: 'How a complaint turns into a shipped fix.',
    kinds: ['github'],
  },
];

/** Builds the page's view model from the loaded rows. Pure. */
export function buildConnectorsView(data: PageDataInput): ConnectorsView {
  const byKind = new Map<string, ConnectorRowInput>();
  for (const row of data.rows) byKind.set(row.kind, row);

  let countConnected = 0;
  for (const kind of ['gmail', 'slack', 'chat_widget', 'stripe', 'notion', 'github'] as const) {
    if (byKind.get(kind)?.state === 'connected') countConnected += 1;
  }

  const widgetSiteCount = data.widgetSites.length;

  const groups = GROUP_ORDER.map((group) => ({
    title: group.title,
    blurb: group.blurb,
    cards: group.kinds.map((kind) => {
      const row = byKind.get(kind);
      return cardFor(
        row ?? {
          kind,
          state: 'not_connected',
          scopes: null,
          externalAccount: null,
          connectedByName: null,
          createdAt: null,
        },
        widgetSiteCount,
        kind === 'chat_widget' ? data.widgetKey : null,
        kind === 'chat_widget' ? data.widgetSites : [],
        data.slackChannelNames,
        data.starterPrompts,
      );
    }),
  }));

  return {
    countConnected,
    countTotal: 6,
    notice: data.notice,
    groups,
  };
}
