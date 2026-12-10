/**
 * The connectors page's view model (W-50): the pure shape the screen
 * renders. Rows and dialogs derive entirely from this, so the Q-bar and
 * unit tests can judge every word without a database.
 */
import type { ConnectorKind, ConnectorCardState, NestConnectorKey } from './copy';
import { CONNECTOR_NAMES, NEST_ITEMS } from './copy';
import { honestConnectorState } from '@/core/shared/connector-state';

/**
 * DB-5 (OD-11): self-hosted mode is expressed through the existing
 * SITE_WIDGET_KEY lever, set only on the hosted deployment. Google shows its
 * "unverified app" warning only for Pigeon's own hosted OAuth client, so the
 * Gmail card's preparation alert (todo_CeWSYDVo) renders on the hosted
 * deployment only, and only while Google's verification is pending: flipping
 * GOOGLE_OAUTH_VERIFIED to 1 hides it, an env change, not a code change.
 */
export function showGoogleUnverifiedAlert(env: {
  googleOauthVerified: boolean;
  siteWidgetKey?: string | undefined;
}): boolean {
  return !env.googleOauthVerified && env.siteWidgetKey !== undefined;
}

export interface ConnectorCardVm {
  kind: ConnectorKind;
  name: string;
  state: ConnectorCardState;
  /** The connected account, e.g. the support address or "142 pages". */
  account: string | null;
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
  /** The live last-synced time (W-55): the card reads it from the scope line. */
  lastSyncedAt: Date | null;
}

interface ConnectorGroupVm {
  title: string;
  blurb: string;
  cards: readonly ConnectorCardVm[];
}

export interface ConnectorsView {
  countConnected: number;
  countTotal: number;
  notice: string | null;
  groups: readonly ConnectorGroupVm[];
  /** One "Still in the nest" row: the real votes (CK-3), never constants. */
  nest: readonly {
    key: NestConnectorKey;
    name: string;
    description: string;
    /** The connector_vote rows for this connector — zero when nobody voted. */
    votes: number;
    /** Whether the signed-in person has spent their one vote here. */
    votedByMe: boolean;
  }[];
}

export interface ConnectorRowInput {
  kind: string;
  state: string;
  scopes: string | null;
  externalAccount: string | null;
  connectedByName: string | null;
  createdAt: Date | null;
  lastSyncedAt: Date | null;
  /** Whether the row holds the access token its consumers need (item 4):
   * the page's Connected chip must be backed by the same thing the sync
   * selects on. Undefined for rows whose consumer predates the field. */
  hasAccessToken?: boolean;
}

export interface PageDataInput {
  rows: readonly ConnectorRowInput[];
  slackChannelNames: readonly string[];
  widgetSites: readonly string[];
  widgetKey: string | null;
  starterPrompts: readonly string[];
  /** Global nest votes by connector key (CK-3): what the counts display. */
  nestVotes: Readonly<Record<string, number>>;
  /** The signed-in person's spent nest keys. */
  myNestVotes: readonly string[];
  notice: string | null;
}

/**
 * The card's state chip (W-58): every card names its state in the chip slot
 * the way the prototype draws it — Connected in green, Needs attention in
 * orange, and Not connected (the exact words) in the neutral tone. A
 * disconnected card keeps its chip instead of an empty slot, so the state
 * is visible on the card, not just implied by the missing Connected chip.
 */
export function stateChip(state: ConnectorCardState): {
  label: string;
  tone: 'green' | 'orange' | 'neutral';
} {
  if (state === 'connected') return { label: 'Connected', tone: 'green' };
  if (state === 'needs_attention') return { label: 'Needs attention', tone: 'orange' };
  return { label: 'Not connected', tone: 'neutral' };
}

/** The date words of "Connected Sep 14, 9:05 AM by Wren." */
function formatConnectedAt(date: Date): string {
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
 * The synced segment of the Notion card's scope line (W-55): the live
 * last-synced time, the prototype's "synced just now" while fresh and the
 * clock time afterwards, so the card always matches the row's
 * last_synced_at. Null when the row has never synced.
 */
export function syncedSegment(lastSyncedAt: Date | null, now: Date): string | null {
  if (lastSyncedAt === null) return null;
  const freshMs = 5 * 60 * 1000;
  if (now.getTime() - lastSyncedAt.getTime() < freshMs) return 'synced just now';
  return `synced ${formatConnectedAt(lastSyncedAt)}`;
}

/**
 * The connected scope line (W-51), the way each card words it:
 * "support@birdseed.example / read, send", "142 pages / synced just now /
 * read only", "3 shared channels / read, post", and the chat widget's
 * real allowed sites (CK-3) — never the prototype's invented
 * "Installed on app and docs".
 */
function connectedScopeLine(
  row: ConnectorRowInput,
  widgetSites: readonly string[],
  channelCount: number,
  now: Date,
): string | null {
  const account = row.externalAccount;
  const scopes = row.scopes;
  if (row.kind === 'chat_widget') {
    // CK-3: name the workspace's real allowed sites. An empty allow-list
    // refuses every visitor (the widget's own check), so the fallback says
    // the chat is closed — it never invents sites.
    if (widgetSites.length === 0) {
      return account
        ? `${account} / No allowed sites`
        : 'No allowed sites — no site can show the chat yet.';
    }
    const sites = `${widgetSites.length} ${widgetSites.length === 1 ? 'site' : 'sites'}: ${widgetSites.join(', ')}`;
    return account ? `${account} / ${sites}` : sites;
  }
  if (row.kind === 'slack') {
    // The prototype ties Slack's scopes to the shared-channel behavior.
    const channels = `${channelCount} shared ${channelCount === 1 ? 'channel' : 'channels'}`;
    return scopes ? `${channels} / ${scopes}` : channels;
  }
  if (row.kind === 'notion') {
    // W-55: the prototype's three-part line — pages, the live synced time,
    // scopes. The synced segment is what a sync updates on the card.
    const synced = syncedSegment(row.lastSyncedAt, now);
    const head = account ?? scopes;
    if (synced && head) return `${head} / ${synced} / ${scopes ?? 'read only'}`;
    if (synced) return `${synced} / ${scopes ?? 'read only'}`;
    return head;
  }
  if (row.kind === 'stripe') {
    // D-1 (OD-15): the real account's name (the adapter proved it off
    // GET /v1/account) leads the line, and test mode is always named
    // (W-54: test mode only, ever).
    if (account && scopes) return `${account} / test mode / ${scopes}`;
    return account ?? scopes;
  }
  if (account && scopes) return `${account} / ${scopes}`;
  return account ?? scopes;
}

/** The "Connected … by …." meta line, or null when the card is not honestly connected. */
function connectedMetaLine(row: ConnectorRowInput, state: ConnectorCardState): string | null {
  if (state !== 'connected' || row.createdAt === null) return null;
  // The prototype names the person by first name: "Connected … by Wren."
  const name = row.connectedByName?.split(' ')[0] ?? 'a workspace member';
  return `Connected ${formatConnectedAt(row.createdAt)} by ${name}.`;
}

/**
 * The Needs-attention card's scope line (W-59, woc_er6): what happened,
 * the honest cost — nothing has been read since the last sync — and the
 * stop time so "revoked" has a when. The last sync is the last moment
 * reading worked, which is the stop time a revoked connector can name
 * without a new column.
 */
function needsAttentionScopeLine(row: ConnectorRowInput, _now: Date): string {
  const where =
    row.kind === 'chat_widget'
      ? 'the widget'
      : (CONNECTOR_NAMES[row.kind as ConnectorKind] ?? row.kind);
  // The last sync is the last moment reading worked — the stop time a
  // revoked connector can name without a new column.
  const stopped = row.lastSyncedAt
    ? `Nothing has been read since ${formatConnectedAt(row.lastSyncedAt)}.`
    : 'Nothing has been read through this connection.';
  return `Access was revoked in ${where}. ${stopped} Connect ${where} again on this card.`;
}

function stateFor(row: ConnectorRowInput, deployed: boolean): ConnectorCardState {
  // The one honest-state rule (item 4), shared with the sidebar's count
  // (data-access/setup's countConnectors) so no two renderers disagree.
  return honestConnectorState(row, deployed);
}

function cardFor(
  row: ConnectorRowInput,
  widgetSites: readonly string[],
  widgetKey: string | null,
  channelNames: readonly string[],
  starterPrompts: readonly string[],
  now: Date,
  deployed: boolean,
): ConnectorCardVm {
  const kind = row.kind as ConnectorKind;
  const isWidget = kind === 'chat_widget';
  // GH-1 (todo_OYwI6hF9): every slot on the card reads the HONEST state, not
  // the raw row — a row the honest rule demotes must not keep its Connected
  // scope line, its "Connected … by …" meta, or the account it never really
  // served reads for. Demoted is the same shape as a never-connected card.
  const state = stateFor(row, deployed);
  return {
    kind,
    name: CONNECTOR_NAMES[kind] ?? row.kind,
    state,
    account: state === 'not_connected' ? null : row.externalAccount,
    scopeLine:
      state === 'connected'
        ? connectedScopeLine(row, widgetSites, channelNames.length, now)
        : state === 'needs_attention'
          ? needsAttentionScopeLine(row, now)
          : null,
    connectedMeta: connectedMetaLine(row, state),
    channelNames: kind === 'slack' ? channelNames : [],
    widgetKey: isWidget ? widgetKey : null,
    widgetSites: isWidget ? widgetSites : [],
    starterPrompts: isWidget ? starterPrompts : [],
    lastSyncedAt: row.lastSyncedAt,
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
export function buildConnectorsView(
  data: PageDataInput,
  now: Date = new Date(),
  deployed = false,
): ConnectorsView {
  const byKind = new Map<string, ConnectorRowInput>();
  for (const row of data.rows) byKind.set(row.kind, row);

  let countConnected = 0;
  for (const kind of ['gmail', 'slack', 'chat_widget', 'stripe', 'notion', 'github'] as const) {
    // Item 4: the count uses the same honest state the cards render, so the
    // sidebar chip and the Gmail card can never disagree.
    if (byKind.get(kind) && stateFor(byKind.get(kind)!, deployed) === 'connected') {
      countConnected += 1;
    }
  }

  const widgetSites = data.widgetSites;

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
          lastSyncedAt: null,
        },
        widgetSites,
        kind === 'chat_widget' ? data.widgetKey : null,
        data.slackChannelNames,
        data.starterPrompts,
        now,
        deployed,
      );
    }),
  }));

  // CK-3: the nest's counts are the vote rows, and "voted by me" is the
  // signed-in person's own rows — nothing on the screen is a constant.
  const nest = NEST_ITEMS.map((item) => ({
    key: item.key,
    name: item.name,
    description: item.description,
    votes: data.nestVotes[item.key] ?? 0,
    votedByMe: data.myNestVotes.includes(item.key),
  }));

  return {
    countConnected,
    countTotal: 6,
    notice: data.notice,
    groups,
    nest,
  };
}
