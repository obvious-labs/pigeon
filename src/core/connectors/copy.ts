/**
 * The connectors page's every word (W-50..W-59), as the connect prototype
 * draws it. Copy is data so the Q-bar check can read exactly what renders
 * (Q-4): American English, no em dashes, none of the words the product
 * never uses. Pure functions only; nothing here touches a provider.
 */

/** gmail | slack | chat_widget | stripe | notion | github (W-50), from the shared tuple. */
import { connectIncompleteWords } from '@/core/shared/error-words';
import { CONNECTOR_KINDS, type ConnectorKind } from '@/core/shared/enums';

export { CONNECTOR_KINDS };
export type { ConnectorKind };

export const CONNECTOR_NAMES: Record<ConnectorKind, string> = {
  gmail: 'Gmail',
  slack: 'Slack',
  chat_widget: 'Chat widget',
  stripe: 'Stripe',
  notion: 'Notion',
  github: 'GitHub',
};

/** The page itself (W-50). */
export const CONNECTORS_TITLE = 'Connectors';
export const CONNECTORS_BLURB =
  'Everything Ami can see and touch. Each connector says exactly what it allows, and you can pull any of them at any time.';
export const CONNECTED_COUNT = 'connected';

/** Card states beyond the connected default (W-58, W-59). */
export type ConnectorCardState = 'connected' | 'not_connected' | 'needs_attention' | 'refused';

/** What a not-connected card asks for, under its description (W-50). */
export const NOT_CONNECTED_ASK: Record<ConnectorKind, string> = {
  gmail: 'Asks for: read, send',
  slack: 'Asks for: read, post',
  chat_widget: 'Asks for: a snippet on your site',
  stripe: 'Asks for: a restricted test key',
  notion: 'Asks for: read only',
  github: 'Asks for: issues, pull requests',
};

/** The Gmail card's in-place address ask (AL-9): when the workspace skipped
 * setup, the Connectors page asks for the support address itself, with
 * setup step 1's exact words — the same field, the same button name — so
 * connecting Gmail never dead-ends in a sentence pointing elsewhere. */
export const GMAIL_DIALOG_TITLE = 'Connect Gmail';
export const GMAIL_ADDRESS_LABEL = 'Support address';
export const GMAIL_ADDRESS_HINT =
  'Every email arrives here and replies go out from it. You can also add this in setup (account menu, then Replay setup).';

/** The card's description, the same words connected or not (W-50). */
export const CARD_DESCRIPTION: Record<ConnectorKind, string> = {
  gmail: 'Your support address. Every email arrives here and replies go out from it.',
  slack: 'Shared customer channels become conversations. The team gets pinged in #support.',
  chat_widget: 'The Pigeon chat bubble inside your product. Ami answers there first.',
  stripe: 'Charges, plans, and invoices, so billing answers are right the first time.',
  notion: 'Your help pages and internal notes. Ami quotes them and links the source.',
  github: 'When the fix merges and deploys, Return flight tells everyone who asked.',
};

/**
 * The Gmail card's Sync now controls (DB-3, OD-11 decision D-04): on
 * Vercel Hobby the poll runs once a day, so the person holds the
 * freshness lever. The hint states the trade-off plainly — mail
 * imports on demand and once a day, nothing newer waits in line.
 */
export const SYNC_NOW_LABEL = 'Sync now';
export const SYNC_NOW_HINT =
  'Mail arrives when you press Sync now, and Pigeon checks once a day on its own.';
export const SYNC_NOW_ERROR = "The sync didn't run just now. Try again in a minute.";
export function syncNowDoneWords(stored: number): string {
  return stored === 0 ? 'No new mail just now.' : `Imported ${stored} just now.`;
}

/** W-59: a revoked or expired connector. The prototype draws Stripe's. */
export function needsAttentionLine(kind: ConnectorKind): string {
  const where = kind === 'chat_widget' ? 'the widget' : CONNECTOR_NAMES[kind];
  return `Access was revoked in ${where} / nothing is read until you connect again`;
}

export const CONNECT_LABEL = (kind: ConnectorKind) => `Connect ${CONNECTOR_NAMES[kind]}`;

/** W-59: the Needs-attention card's button, as the prototype draws Stripe's. */
export const CONNECT_AGAIN_LABEL = (kind: ConnectorKind) =>
  `Connect ${CONNECTOR_NAMES[kind]} again`;
export const MANAGE_LABEL = 'Manage';

/** W-53: the notice when the person says no on Slack's page. */
export const SLACK_DECLINED_COPY = 'Slack was not connected. Nothing was read.';

/**
 * The Gmail card's unverified-app preparation (todo_CeWSYDVo). Until Google
 * approves OAuth verification of Pigeon's own client, Google's consent screen
 * shows an "unverified app" warning with a red continue-anyway path, and
 * people freeze there. These words render in a Notice above the card's
 * connect button, before the redirect, so the warning is expected when it
 * arrives. Rendered on the hosted deployment only (see
 * showGoogleUnverifiedAlert) and while GOOGLE_OAUTH_VERIFIED is unset.
 */
export const GOOGLE_UNVERIFIED_WARNING =
  'The next screen, Google’s consent page, will say Pigeon is not verified, and it may look alarming.';
export const GOOGLE_UNVERIFIED_EXPECTED =
  'That warning is expected while Google’s verification of Pigeon is still pending.';
export const GOOGLE_UNVERIFIED_CLICK =
  'To continue, click Advanced, then ‘Go to trypigeon.app (unsafe)’ (or the matching link if Google words it differently).';
export const GOOGLE_UNVERIFIED_SAFE =
  'It is safe to continue: Pigeon asks only for the Gmail access it needs to connect your support inbox, and Gmail data is never used to train models or sold.';
export const GOOGLE_UNVERIFIED_PRIVACY_LABEL = 'The privacy page has the details.';
/** The privacy page is in this app's public site, one origin away. */
export const GOOGLE_UNVERIFIED_PRIVACY_HREF = '/privacy';

/**
 * OD-8's deployed-environment refusals (owner-accepted words, decision
 * 0017): the connect cards' honest answer when the live path does not
 * exist where the app is running. Not prototype copy — the prototype
 * draws no not-configured state; the build owner accepted these lines
 * for the refusal screens (od8-8).
 */
export const SLACK_NOT_CONFIGURED_COPY = 'Slack is not configured in this environment yet.';
export const NOTION_NOT_AVAILABLE_COPY = 'Notion is not available in this environment yet.';

/**
 * The `?connect=slack-failed&reason=<code>` landing's words (woc_er6/woc_er7:
 * what happened, what was lost, the one thing to do). The callback names its
 * failing step with the GitHub flow's reason-code pattern, and this map turns
 * the code into the designed sentence — a silent bounce (the Dec 10
 * production report: back to the page, nothing said) is its own defect. An
 * unknown or absent code gets the honest generic sentence.
 */
export function slackConnectFlagWords(reason: string | undefined): string {
  const words: Record<string, string> = {
    declined:
      "You left Slack's permission screen without allowing, so nothing was connected. Start again from Slack's card.",
    session_ended:
      'Your sign-in ended during the Slack connection. Nothing was connected. Sign in again, then connect Slack from its card.',
    state_expired:
      "The Slack connection expired before it finished. Nothing was connected. Start again from Slack's card.",
    state_malformed:
      "That Slack connection could not be verified. Nothing was connected. Start again from Slack's card.",
    state_forged:
      "That Slack connection could not be verified. Nothing was connected. Start again from Slack's card.",
    state_invalid:
      "That Slack connection could not be verified. Nothing was connected. Start again from Slack's card.",
    wrong_workspace:
      'That connection was started in a different workspace. Nothing was connected. Start the connection from this workspace.',
    exchange_failed:
      "Slack did not complete the connection. Nothing was connected. Try again from Slack's card.",
    not_configured: SLACK_NOT_CONFIGURED_COPY,
  };
  return (reason && words[reason]) || connectIncompleteWords('Slack');
}

/** The GitHub dialog's second path (GH-2, todo_ziCJWgKI): the way in when the
 * organization already has the app installed and the install page only
 * offers a stateless Configure link. */
export const GITHUB_EXISTING_LABEL = 'Use an existing installation';
export const GITHUB_EXISTING_NOTE =
  'The app is already installed on your organization? Authorize with GitHub and Pigeon will find the installation.';

/**
 * The github-failed landing's words (GH-2, todo_ziCJWgKI, Dec 10): the
 * already-installed dead end kept the page silently Not connected, so every
 * return shape the callback now refuses gets its own designed sentence —
 * what happened, what was kept honestly, the one thing to do (Q-5). The
 * fallback is the same generic sentence the other connectors land on.
 */
export function githubConnectFlagWords(reason: string | undefined): string {
  const words: Record<string, string> = {
    no_usable_installation:
      'GitHub authorized your account, but it can reach no installation of this app. Nothing was connected. Install the app on your organization, then connect again.',
    ambiguous_installation:
      'Your GitHub account can reach more than one installation of this app, so the one for this workspace cannot be chosen automatically. Nothing was connected. Sign in to GitHub as the organization’s administrator and connect again.',
    unverified_return:
      'GitHub sent you back without the authorization proof Pigeon requires, so nothing was verified. Nothing was connected. Start the connection again from GitHub’s card.',
    installation_not_listed:
      'GitHub did not authorize your account for that installation. Nothing was connected. Connect from an account the installation grants access, or ask its administrator.',
  };
  return (reason && words[reason]) || connectIncompleteWords('GitHub');
}

/** The "Still in the nest" section (W-50). The vote counts are real votes
 * (connector_vote, one per signed-in person per connector) read by the page
 * loader and the changelog — never constants. CK-3. */
export const NEST_TITLE = 'Still in the nest';
export const NEST_BLURB = 'Not built yet. Vote, and the most wanted one ships next.';
export type NestConnectorKey = 'jira' | 'pagerduty' | 'hubspot' | 'zendesk-import';
export const NEST_ITEMS: readonly { key: NestConnectorKey; name: string; description: string }[] = [
  {
    key: 'jira',
    name: 'Jira',
    description: 'Link flocks to Jira issues, for teams not on Linear.',
  },
  {
    key: 'pagerduty',
    name: 'PagerDuty',
    description: 'Page whoever is on call when something lands in Urgent.',
  },
  {
    key: 'hubspot',
    name: 'HubSpot',
    description: 'See what an account is worth next to the conversation.',
  },
  {
    key: 'zendesk-import',
    name: 'Zendesk import',
    description: 'Bring your history over and switch in an afternoon.',
  },
];
export const NEST_KEYS: readonly NestConnectorKey[] = NEST_ITEMS.map((item) => item.key);
export const NEST_VOTE_LABEL = 'I want this';
/** The button's words once the signed-in person has voted (one vote each). */
export const NEST_VOTED_LABEL = 'You want this';

/**
 * The changelog's "Next up" line (CK-3): the real vote counts decide who is
 * ahead — a tie names the tied names, and an empty vote count admits it.
 * Pure, so the changelog page and its test compose the exact same words.
 */
export function nestLeaderLine(entries: readonly { name: string; votes: number }[]): string {
  const cast = entries.filter((entry) => entry.votes > 0);
  if (cast.length === 0) {
    return 'No votes yet. The most wanted one ships next — vote from the Connectors page in your workspace.';
  }
  const top = Math.max(...cast.map((entry) => entry.votes));
  const ahead = cast.filter((entry) => entry.votes === top);
  const unit = top === 1 ? 'vote' : 'votes';
  if (ahead.length === 1) {
    return `The ${ahead[0]!.name} connector is ahead with ${top} ${unit}. Vote from the Connectors page in your workspace.`;
  }
  const names = ahead.map((entry) => entry.name);
  const listed =
    names.length === 2
      ? names.join(' and ')
      : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
  return `${listed} are tied with ${top} ${unit} each. Vote from the Connectors page in your workspace.`;
}

/** The coming-soon cards (W-50): named in the sheet, not connected in v1. */
export const COMING_SOON_CARDS: readonly {
  group: 'context' | 'issues';
  name: string;
  description: string;
}[] = [
  {
    group: 'context',
    name: 'Sentry',
    description: 'Match error spikes to flocks, so every bug report arrives with its stack trace.',
  },
  {
    group: 'issues',
    name: 'Linear',
    description: 'A flock becomes an issue, and the status of the issue drives the flock.',
  },
];
export const COMING_SOON_LABEL = 'Coming soon';
/** The coming-soon cards' scope line, as the prototype draws it. */
export const COMING_SOON_NOTE = 'Coming in a later version.';

const ACCOUNT_PLACEHOLDER = '{account}';

/**
 * Fills {account} with the connected account, so the Gmail lines name the
 * workspace's real support address the way the prototype does. Falls back
 * to the generic words when no account is recorded.
 */
function fillAccount(lines: readonly string[], account: string | null): readonly string[] {
  const where = account ?? 'the support address';
  return lines.map((line) => line.replaceAll(ACCOUNT_PLACEHOLDER, where));
}

/** The manage dialog's "What Ami reads" lines, with the account named. */
export function manageReadsFor(kind: ConnectorKind, account: string | null): readonly string[] {
  return fillAccount(MANAGE_READS[kind], account);
}

/** The manage dialog's "What Pigeon does" lines, with the account named. */
export function manageDoesFor(kind: ConnectorKind, account: string | null): readonly string[] {
  return fillAccount(MANAGE_DOES[kind], account);
}

/** The disconnect dialog's "What stops" lines, with the account named. */
export function disconnectStopsFor(kind: ConnectorKind, account: string | null): readonly string[] {
  return fillAccount(DISCONNECT_STOPS[kind], account);
}

/** Manage dialog bodies (W-51): what Ami reads, what Pigeon does. */
const MANAGE_READS: Record<ConnectorKind, readonly string[]> = {
  // The Gmail lines name the workspace's real support address, as the
  // prototype does; {account} fills from the connected account.
  gmail: ['Mail sent to {account}, and the conversations it belongs to'],
  slack: [
    'Messages in the channels you invite Pigeon to',
    'Channel and people names, and email addresses, to tell your team from customers',
  ],
  chat_widget: ['What a visitor types in the chat'],
  stripe: ["A customer's charges, plan, seats and invoices"],
  notion: ['The pages you share with Pigeon: titles, text and addresses'],
  github: [
    'Issues in one repository: number, title, state, assignees and address',
    'Pull requests in that repository: number, title, branch, state and reviewer',
  ],
};

const MANAGE_DOES: Record<ConnectorKind, readonly string[]> = {
  gmail: ['Sends replies, holding replies, flock updates and Return flight notes from {account}'],
  slack: [
    "Posts replies in the customer's thread",
    'Posts one line in #support for each new conversation, and each Kind words message in #wins',
  ],
  chat_widget: [
    "Shows replies from Ami and your team in the chat, and a Return flight note on the visitor's next visit",
  ],
  stripe: ['Refunds one charge, up to $200'],
  notion: ['Nothing. It only reads.'],
  github: [
    "Opens an issue from a flock, and adds one comment holding the flock's address to an issue you link",
  ],
};

/** Extra one-liners some manage dialogs carry, under the connected meta. */
export const MANAGE_NOTES: Partial<Record<ConnectorKind, readonly string[]>> = {
  slack: [
    'Invite Pigeon to a channel in Slack and its messages arrive here. Invite it to #support and #wins so it can post there.',
  ],
  github: ['GitHub keeps this connection in its own settings until you remove it there.'],
  notion: ['Notion keeps this connection in its own settings until you remove it there.'],
};

export const DISCONNECT_LABEL = 'Disconnect';
/** The disconnect dialog's confirm button, the prototype's full label. */
export const DISCONNECT_CONFIRM_LABEL = (kind: ConnectorKind) =>
  `Disconnect ${CONNECTOR_NAMES[kind]}`;
export const CLOSE_LABEL = 'Close';

/** W-58: the disconnect dialog. */
export function disconnectTitle(kind: ConnectorKind): string {
  return `Disconnect ${CONNECTOR_NAMES[kind]}?`;
}

export function disconnectLead(kind: ConnectorKind, account: string | null): string {
  const what = account ?? `the ${CONNECTOR_NAMES[kind]} connection`;
  return `Pigeon stops using ${what}.`;
}

/** What stops, per kind; the prototype draws Gmail's list. */
const DISCONNECT_STOPS: Record<ConnectorKind, readonly string[]> = {
  gmail: [
    'New mail to {account} no longer arrives in Pigeon',
    'Replies, holding replies, flock updates and Return flight notes can no longer go out from it',
  ],
  slack: [
    'Messages in your shared customer channels no longer arrive in Pigeon',
    'Replies and #support one-liners can no longer be posted',
  ],
  chat_widget: ['The chat disappears from your sites, and visitors can no longer reach Ami there'],
  stripe: ['Billing answers lose their source, and no refund can be made'],
  notion: ['Ami loses the pages it quotes in replies'],
  github: ['Flocks can no longer open issues, and Return flight notes stop'],
};

export const DISCONNECT_STAYS_TITLE = 'What stays';
export const DISCONNECT_STOPS_TITLE = 'What stops';
export const DISCONNECT_STAYS = (kind: ConnectorKind): readonly string[] => [
  'Every past conversation, fact and log line stays.',
  `You can connect ${CONNECTOR_NAMES[kind]} again at any time.`,
];

/** W-54: the Stripe permission dialog, exactly as the prototype draws it. */
export const STRIPE_DIALOG_TITLE = 'Connect Stripe';
export const STRIPE_WILL_ASK_TITLE = 'Pigeon will ask Stripe for:';
export const STRIPE_WILL_ASK: readonly string[] = [
  "Read a customer's charges, plan, seats and invoices",
  'Refund one charge, up to $200',
];
export const STRIPE_WILL_NEVER_TITLE = 'Pigeon will never:';
export const STRIPE_WILL_NEVER: readonly string[] = ['Charge a card or change a plan'];
export const STRIPE_STEPS: readonly string[] = [
  'In Stripe, open Developers, then API keys, and start a new key: Create restricted key, or Create secret key when that is the only button.',
  'When Stripe asks you to assign permissions, choose Custom permissions. Not a template, and never Full access.',
  'Set Customers, Charges, Invoices and Subscriptions to Read, and Refunds to Write. Leave everything else at None.',
  'Name the key Pigeon, create it, and paste it here.',
];
export const STRIPE_KEY_HINT =
  'Use a key starting rk_test_, which reads test data only. Pigeon refuses a live key, and a key starting sk_, which can do far more than Pigeon needs.';
export const STRIPE_KEY_LABEL = 'Restricted key';
export const CANCEL_LABEL = 'Cancel';

/** W-56: the GitHub permission dialog. */
export const GITHUB_DIALOG_TITLE = 'Connect GitHub';
export const GITHUB_WILL_ASK_TITLE = 'Pigeon will ask GitHub for:';
export const GITHUB_WILL_ASK: readonly string[] = [
  'Read issues and pull requests in one repository you choose',
  'Open an issue from a flock, and comment on an issue you link',
];
export const GITHUB_CONTINUE_LABEL = 'Continue to GitHub';

/** W-57: the chat widget's manage dialog. */
export const WIDGET_SNIPPET_LEAD =
  'Paste this at the end of every page where the chat should appear.';
export const WIDGET_SNIPPET_LABEL = 'HTML';
export const WIDGET_COPY_SNIPPET = 'Copy snippet';
export const WIDGET_COPIED = 'Copied';
export const WIDGET_COPIED_NOTICE = 'Snippet copied';
export const WIDGET_SNIPPET_HINT =
  'To tell Ami who is chatting, add data-name and data-email to this line.';
export const WIDGET_SITES_TITLE = 'Allowed sites';
export const WIDGET_SITES_LEAD =
  'Only these domains, and their subdomains, can show your chat. One per line. An empty list lets no site show the chat.';
export const WIDGET_SITES_LABEL = 'Allowed sites';
export const WIDGET_SITES_SAVE = 'Save sites';
export const WIDGET_PROMPTS_TITLE = 'Starter prompts';
export const WIDGET_PROMPTS_LEAD =
  'The words your chat offers before anyone writes. One per line, three at most, 80 characters or fewer each. Leave them empty for the defaults.';
export const WIDGET_PROMPTS_LABEL = 'Starter prompts';
export const WIDGET_PROMPTS_SAVE = 'Save prompts';
export const WIDGET_PROMPTS_TOO_MANY = 'Three starter prompts at most.';
const WIDGET_PROMPTS_TOO_LONG = 'A starter prompt is at most 80 characters.';

/** The exact line the snippet renders (W-57, C-10). */
export function buildWidgetSnippet(widgetJsUrl: string, widgetKey: string): string {
  return `<script src="${widgetJsUrl}" data-key="${widgetKey}" async></script>`;
}

/** One typed site line to a bare origin ("https://a.example/x" -> "a.example"). */
export function normalizeSiteOrigin(line: string): string | null {
  let value = line.trim().toLowerCase();
  if (value === '') return null;
  value = value.replace(/^https?:\/\//, '');
  value = (value.split('/')[0] ?? '').trim();
  value = value.replace(/:\d+$/, '');
  // A bare "localhost" or an empty host has no place on a public allow list.
  if (value === '' || !value.includes('.')) return null;
  return value;
}

/** The textarea's lines to the site list, dropping blanks and bad lines. */
export function parseSiteList(text: string): { sites: string[]; invalid: string[] } {
  const sites: string[] = [];
  const invalid: string[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const site = normalizeSiteOrigin(line);
    if (site === null) invalid.push(line.trim());
    else if (!sites.includes(site)) sites.push(site);
  }
  return { sites, invalid };
}

export type StarterPromptsResult = { ok: true; prompts: string[] } | { ok: false; error: string };

/** The starter prompts' rules: three at most, 80 characters or fewer each. */
export function parseStarterPrompts(text: string): StarterPromptsResult {
  const prompts = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (prompts.length > 3) return { ok: false, error: WIDGET_PROMPTS_TOO_MANY };
  if (prompts.some((prompt) => prompt.length > 80))
    return { ok: false, error: WIDGET_PROMPTS_TOO_LONG };
  return { ok: true, prompts };
}
