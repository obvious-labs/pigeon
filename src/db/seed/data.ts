/**
 * The Bird Seed demo workspace data, taken from the prototypes (Q-6: every
 * person, conversation, flock, count, amount and changelog entry shown in
 * the prototypes). Drawn copy is copied verbatim, American English, no em
 * dashes. Rows the prototypes name are here exactly; the fill rows they
 * only count (the Bug and How-to remainders, the flock members, Shooed) are
 * generated in seedWorkspace.ts, never contradicting a drawn count.
 *
 * Demo day is 2026-12-08 (the prototypes' "today"); every timestamp in the
 * seed is fixed so tests are deterministic and a reset reproduces the same
 * workspace.
 */

/** The eight built-in pigeonholes (W-8) with the tune page's exact words. */
export const PIGEONHOLES = [
  {
    key: 'bug',
    name: 'Bug',
    description: 'Something in the product is broken or behaving wrongly.',
    owner: 'kwame',
    autonomy: 'ask_first',
    color: 'violet',
  },
  {
    key: 'billing',
    name: 'Billing',
    description: 'Charges, invoices, refunds, plans, and seats.',
    owner: 'wren',
    autonomy: 'ask_first',
    color: 'green',
  },
  {
    key: 'how_to',
    name: 'How-to',
    description: 'Someone wants to know how to do a thing that already exists.',
    owner: null,
    autonomy: 'send',
    color: 'orange',
  },
  {
    key: 'feature_request',
    name: 'Feature request',
    description: 'Someone wants a thing that does not exist yet.',
    owner: 'marisol',
    autonomy: 'send',
    color: 'gray',
  },
  {
    key: 'urgent',
    name: 'Urgent',
    description: 'A whole team is blocked, or data may be at risk.',
    owner: 'ingrid',
    autonomy: 'draft_only',
    color: 'ink',
  },
  {
    key: 'needs_a_human',
    name: 'Needs a human',
    description: 'Contracts, legal questions, or anyone upset twice.',
    owner: 'wren',
    // The tune page's label for this hole is "Never Ami".
    autonomy: 'never',
    color: 'violet',
  },
  {
    key: 'kind_words',
    name: 'Kind words',
    description: 'Thanks and praise. Shared in the #wins channel in Slack.',
    owner: null,
    autonomy: 'send',
    color: 'green',
  },
  {
    key: 'shooed',
    name: 'Shooed',
    description: 'Spam and cold sales pitches. Nobody is notified.',
    owner: null,
    // The tune page's label for this hole is "No reply".
    autonomy: 'no_reply',
    color: 'gray',
  },
] as const;

export type PigeonholeKey = (typeof PIGEONHOLES)[number]['key'];

/** The five team members (team prototype); Wren owns the workspace. */
export const TEAM = [
  { key: 'wren', name: 'Wren Castellanos', title: 'Head of customers', role: 'owner' },
  { key: 'marisol', name: 'Marisol Achterberg', title: 'CEO, co-founder', role: 'member' },
  { key: 'ingrid', name: 'Ingrid Halvorsen', title: 'CTO, co-founder', role: 'member' },
  { key: 'kwame', name: 'Kwame Oyelaran', title: 'Founding engineer', role: 'member' },
  { key: 'teo', name: 'Teo Banks', title: 'Founding designer', role: 'member' },
] as const;

type UserKey = (typeof TEAM)[number]['key'];

/** The connector rows the seed writes, in the card's own shape. The unions
 * stay literal so the drizzle insert keeps the schema's column types. */
export type SeedConnectorRow = {
  kind: 'gmail' | 'slack' | 'chat_widget' | 'stripe' | 'notion' | 'github';
  state: 'connected' | 'not_connected' | 'needs_attention' | 'refused';
  scopes: string | null;
  externalAccount: string | null;
};

/** The six connectors, all connected (W-50), worded as the cards say them. */
const CONNECTORS = [
  {
    kind: 'gmail',
    state: 'connected',
    scopes: 'read, send',
    externalAccount: 'support@birdseed.example',
  },
  { kind: 'slack', state: 'connected', scopes: 'read, post', externalAccount: null },
  { kind: 'chat_widget', state: 'connected', scopes: null, externalAccount: null },
  {
    kind: 'stripe',
    state: 'connected',
    scopes: 'read charges, refund up to $200',
    externalAccount: 'Bird Seed, test mode',
  },
  { kind: 'notion', state: 'connected', scopes: 'read only', externalAccount: '142 pages' },
  {
    kind: 'github',
    state: 'connected',
    scopes: 'issues, pull requests',
    externalAccount: 'birdseed/app',
  },
] as const;

/**
 * The connector rows for a seed run, mode-aware (GH-1, todo_OYwI6hF9).
 *
 * Where the emulated double actually serves reads (CI, sandbox, the checker
 * venues and local db:seed), the demo draw is exact: all six connected,
 * GitHub at birdseed/app — the W-12 sidebar count stays 6 of 6 there.
 *
 * In a deployed environment (preview, production) the gateway calls real
 * GitHub and birdseed/app does not exist, so the seeded GitHub row is
 * written honestly as not_connected: no account line, no scope line, a
 * Connect button. The row is still written (the summary stays 6 rows), but
 * the page and sidebar count it through the honest-state rule
 * (core/shared/connector-state), so the demo workspace in a deployed
 * environment reads Connectors 5 of 6 — the truthful count while no real
 * repository is connected. W-12's 6 of 6 keeps holding wherever the demo is
 * actually drawn from the emulated double.
 */
export function connectorsForSeed(deployed: boolean): SeedConnectorRow[] {
  if (!deployed) return CONNECTORS.map((c) => ({ ...c }));
  return CONNECTORS.map((c) =>
    c.kind === 'github'
      ? { kind: c.kind, state: 'not_connected', scopes: null, externalAccount: null }
      : { ...c },
  );
}

/**
 * The chat widget's allowed sites ("Installed on app and docs", W-57), plus the
 * deployed Pigeon host itself (trypigeon.app), where the checker embeds the
 * widget to verify the launcher (C-6). localhost is the sandbox/dev host: the
 * checker's own public/widget-test.html page, served from the app at
 * http://localhost:3000 (TODO 1.3).
 */
export const CHAT_WIDGET_SITES = [
  'https://app.birdseed.example',
  'https://docs.birdseed.example',
  'https://trypigeon.app',
  'https://www.trypigeon.app',
  'http://localhost:3000',
];

/**
 * The shared customer Slack channels (C-11): channel id to workspace via
 * the Slack connector. #fieldnote-studio is shared with Fieldnote Studio,
 * as the customer prototype draws it.
 */
export const SHARED_SLACK_CHANNELS = [
  {
    id: 'slc-fieldnote-studio',
    channelId: 'C-fieldnote-studio',
    name: '#fieldnote-studio',
    company: 'Fieldnote Studio',
  },
] as const;

/** The three house rules (Ami page, W-44), verbatim. */
export const HOUSE_RULES = [
  'Never promise a date for a fix.',
  'Anything legal or about contracts goes to a human.',
  'If someone is upset twice, hand over and say so.',
] as const;

/**
 * A conversation the prototypes name. `status` is one of the three stored
 * states (needs_you | waiting_on_customer | done); every chip in the
 * prototypes is derived from a draft, a reply's sender, or a snooze.
 * `at` is the first message's time; "Yesterday" rows are 2026-12-07 and
 * Katya's "Mon" row is 2026-11-30.
 */
export interface ConversationSpec {
  id: string;
  hole: PigeonholeKey;
  name: string;
  subject: string;
  body: string;
  at: string;
  status?: 'needs_you' | 'waiting_on_customer' | 'done';
  /** "Sorted by Ami, 98% sure" (W-16). */
  conf?: number;
  /** The second hole Ami considered, for the low-confidence verdict's
   * two-hole sentence (answer.html's Cedric unsure state). */
  sortAlternative?: PigeonholeKey;
  draft?: { body: string; refundCents?: number };
  reply?: { by: 'ami' | 'wren'; at: string; body: string };
  /** The Gmail thread id an emulated send replies through; the Gmail
   * double only accepts threads in its scripted inbox. */
  externalThreadId?: string;
  snoozedUntil?: string;
  handoff?: {
    reason: 'contract_question' | 'upset_twice' | 'legal_and_security';
    rule: string;
    facts: string;
    worth?: string;
    /** Every handoff sends the holding reply exactly once (W-40): the
     * fields are required so a handoff spec cannot land silent. */
    holdingAt: string;
    holdingBody: string;
  };
  loopIn?: UserKey;
  // Customer detail where the prototypes draw it (W-16).
  company?: string;
  email?: string;
  plan?: string;
  seats?: number;
  since?: string;
  renews?: string;
  /** The newest rating word, for the "Last rating" row (answer.html). */
  rating?: string;
  /** The customer panel's Connected rows (answer.html), in its order. */
  connected?: { label: string; value: string }[];
}

const REPLY = (first: string, text: string) => `Hi ${first}, ${text}`;

/**
 * The 52 named open conversations, Malin's snoozed one, and the three done
 * ones the prototypes draw (W-12, W-14, the answer states, handoff.html).
 */
export const CONVERSATIONS: ConversationSpec[] = [
  // --- Billing: 7 open, newest first (W-14) ---------------------------------
  {
    id: 'cnv-nell-duplicate-charge',
    hole: 'billing',
    name: 'Nell Abara',
    company: 'Fieldnote Studio',
    email: 'nell.abara@fieldnote.example',
    plan: 'studio',
    seats: 2,
    since: '2025-03-01',
    // The customer panel (answer.html): four conversations, the last
    // rating, and the connected-account facts.
    rating: 'Great',
    connected: [
      { label: 'Stripe customer', value: '2 charges this month' },
      { label: 'Slack channel', value: '#fieldnote-studio' },
    ],
    subject: 'I was charged twice this month',
    body: 'Hi, I just looked at our card statement and Bird Seed charged us twice on November 3rd. Same amount both times. Can you check and refund one of them? Thanks!',
    at: '2026-12-08T10:31:00Z',
    conf: 98,
    // Ties the demo draft's send to the Gmail double's scripted inbox, so
    // approving it on emulated main shows the sent state instead of the
    // double's no-thread refusal.
    externalThreadId: 'thread-dark-mode',
    draft: {
      body: "Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.",
      refundCents: 5800,
    },
  },
  {
    id: 'cnv-anders-vat-invoice',
    hole: 'billing',
    name: 'Anders Koll',
    subject: 'Need an invoice with our VAT number',
    body: 'Could you add our VAT ID to the October invoice? We need it for our accountant, and the one we received does not show it.',
    at: '2026-12-08T10:02:00Z',
    conf: 97,
    draft: {
      body: "Hi Anders, I've reissued the October invoice with your VAT ID and sent it to your billing address, so your accountant has a copy that shows it. Your next invoice will carry the number automatically. Write back if anything else is missing.",
    },
  },
  {
    id: 'cnv-hana-annual-billing',
    hole: 'billing',
    name: 'Hana Morikawa',
    subject: 'Switching from monthly to annual',
    body: 'We would like to move to annual billing. Can you tell us what the prorated amount would be for this month?',
    at: '2026-12-08T09:47:00Z',
    conf: 94,
  },
  {
    id: 'cnv-yusuf-receipt-email',
    hole: 'billing',
    name: 'Yusuf Rahal',
    subject: 'Receipt went to the wrong email',
    body: 'Our receipts still go to someone who left the company. Can you send them to our finance address instead?',
    at: '2026-12-08T09:15:00Z',
    conf: 93,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:17:00Z',
      body: REPLY(
        'Yusuf',
        "done. Receipts now go to your finance address, and I've resent this month's receipt there. Nothing else on the account has changed.",
      ),
    },
  },
  {
    id: 'cnv-camille-nonprofit',
    hole: 'billing',
    name: 'Camille Duret',
    subject: 'Do you offer a nonprofit discount?',
    body: 'We are a small nonprofit and wondered whether there is a discount for organizations like ours.',
    at: '2026-12-07T15:40:00Z',
    conf: 91,
  },
  {
    id: 'cnv-desmond-declined-card',
    hole: 'billing',
    name: 'Desmond Ashby',
    subject: 'Card declined but it is valid',
    body: 'Our card keeps getting declined on renewal, but the same card works everywhere else.',
    at: '2026-12-07T16:12:00Z',
    status: 'waiting_on_customer',
    conf: 85,
  },
  {
    id: 'cnv-katya-remove-seat',
    hole: 'billing',
    name: 'Katya Bozhko',
    subject: 'Remove a seat we no longer use',
    body: 'One of our teammates left, can we drop their seat from the plan before the next invoice?',
    at: '2026-11-30T09:05:00Z',
    conf: 95,
    reply: {
      by: 'ami',
      at: '2026-11-30T09:06:00Z',
      body: REPLY(
        'Katya',
        "the seat is off the plan and your next invoice drops by $29.00. The seat's data stays, so nothing your teammate worked on is lost.",
      ),
    },
  },
  {
    id: 'cnv-malin-pause-plan',
    hole: 'billing',
    name: 'Malin Ostrander',
    company: 'Copperleaf Design',
    email: 'malin.ostrander@copperleaf.example',
    subject: 'Pausing our plan for the summer',
    body: 'We close the studio in July. Can we pause our plan for the month and pick it up again in August?',
    at: '2026-12-07T15:05:00Z',
    conf: 94,
    snoozedUntil: '2026-12-09T09:00:00Z',
  },
  // --- Feature request: 9 (W-12) --------------------------------------------
  {
    id: 'cnv-cedric-weekend-rates',
    hole: 'feature_request',
    name: 'Cedric Quennell',
    subject: 'Different rates for weekends',
    body: 'We bill weekend work at a higher rate. Could the rate depend on the day?',
    at: '2026-12-08T10:20:00Z',
    // Below the confidence threshold, so Ami did not draft (W-30). The
    // prototype's unsure state draws the two-hole verdict: How-to as the
    // alternative (answer.html, Cedric Quennell).
    conf: 52,
    sortAlternative: 'how_to',
  },
  {
    id: 'cnv-ines-calendar-events',
    hole: 'feature_request',
    name: 'Ines Grimaldi',
    subject: 'Link time entries to calendar events',
    body: 'Can time entries be created from my calendar events?',
    at: '2026-12-08T10:05:00Z',
    conf: 61,
  },
  {
    id: 'cnv-ines-budget-alert',
    hole: 'feature_request',
    name: 'Ines Okafor',
    subject: 'A budget alert on projects',
    body: "I'd love an alert when a project reaches 80 percent of its budget.",
    at: '2026-12-08T09:40:00Z',
    conf: 92,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:41:00Z',
      body: REPLY(
        'Ines',
        "added to the feature request board with your description. I'll write to you here when it ships.",
      ),
    },
  },
  {
    id: 'cnv-alba-zapier',
    hole: 'feature_request',
    name: 'Alba Thackeray',
    subject: 'Zapier connection',
    body: 'Do you have a Zapier connection?',
    at: '2026-12-08T08:55:00Z',
    conf: 90,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:56:00Z',
      body: REPLY(
        'Alba',
        "there is no Zapier connection yet. I've noted your vote for one, and I'll write here the moment it exists.",
      ),
    },
  },
  {
    id: 'cnv-ravi-per-client-reports',
    hole: 'feature_request',
    name: 'Ravi Kasprzak',
    subject: 'Per-client reports',
    body: 'Can you add a report that groups hours by client?',
    at: '2026-12-08T08:10:00Z',
    conf: 89,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:11:00Z',
      body: REPLY(
        'Ravi',
        "the report you described is on the feature board. I'll let you know here when it ships.",
      ),
    },
  },
  {
    id: 'cnv-cedric-recurring-invoices',
    hole: 'feature_request',
    name: 'Cedric Yamamoto',
    subject: 'Recurring invoices',
    body: 'Is there a way to set up an invoice that repeats every month?',
    at: '2026-12-08T07:30:00Z',
    conf: 88,
    reply: {
      by: 'ami',
      at: '2026-12-08T07:31:00Z',
      body: REPLY(
        'Cedric',
        "not yet. Recurring invoices are on the feature board with your vote, and I'll write here when it lands.",
      ),
    },
  },
  {
    id: 'cnv-linnea-jira',
    hole: 'feature_request',
    name: 'Linnea Ibarra',
    subject: 'Do you integrate with Jira?',
    body: 'Do you integrate with Jira? We track all our work there.',
    at: '2026-12-08T06:05:00Z',
    conf: 87,
    reply: {
      by: 'ami',
      at: '2026-12-08T06:06:00Z',
      body: REPLY(
        'Linnea',
        "Jira is coming but is not connected yet. Your vote is noted on the Connectors page, and I'll write here when it arrives.",
      ),
    },
  },
  {
    id: 'cnv-bastien-invoice-reminders',
    hole: 'feature_request',
    name: 'Bastien Fenwick',
    subject: 'Invoice reminders by text message',
    body: 'Could invoices send a reminder by text message as well as email?',
    at: '2026-12-08T06:50:00Z',
    conf: 86,
    reply: {
      by: 'ami',
      at: '2026-12-08T06:51:00Z',
      body: REPLY(
        'Bastien',
        "text message reminders are not built yet. I've added your vote to the feature board and will write here when it ships.",
      ),
    },
  },
  {
    id: 'cnv-cosima-approvals',
    hole: 'feature_request',
    name: 'Cosima Grimaldi',
    subject: 'Team timesheet approvals',
    body: 'Could a manager approve timesheets before they go on an invoice?',
    at: '2026-12-07T14:20:00Z',
    conf: 84,
    reply: {
      by: 'ami',
      at: '2026-12-07T14:21:00Z',
      body: REPLY(
        'Cosima',
        "manager approvals are not built yet. Your request is on the feature board, and I'll write here when it ships.",
      ),
    },
  },
  // --- How-to: 20 named of 23 (W-12) ----------------------------------------
  {
    id: 'cnv-oskar-invite-teammate',
    hole: 'how_to',
    name: 'Oskar Oyelowo',
    email: 'oskar.oyelowo@mailoskaroyelo.example',
    subject: 'How do I invite a teammate?',
    body: 'Hi, how do I invite a teammate to our workspace?',
    at: '2026-12-08T10:36:00Z',
    conf: 95,
    reply: {
      by: 'ami',
      at: '2026-12-08T10:38:00Z',
      body: REPLY(
        'Oskar',
        'in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.',
      ),
    },
  },
  {
    id: 'cnv-bastien-remove-client',
    hole: 'how_to',
    name: 'Bastien Gentile',
    subject: 'Remove a client',
    body: 'Thanks. One more thing: does this work for contractors too?',
    at: '2026-12-08T10:16:00Z',
    conf: 93,
    reply: {
      by: 'ami',
      at: '2026-12-08T10:17:00Z',
      body: REPLY(
        'Bastien',
        'yes, the same steps work for contractors. Open the client, choose Remove, and their history stays in your reports.',
      ),
    },
  },
  {
    id: 'cnv-naomi-second-admin',
    hole: 'how_to',
    name: 'Naomi Quiroga',
    subject: 'Add a second admin',
    body: 'Can another person manage billing for us?',
    at: '2026-12-08T10:14:00Z',
    conf: 92,
    reply: {
      by: 'ami',
      at: '2026-12-08T10:15:00Z',
      body: REPLY(
        'Naomi',
        'yes. Invite them from Settings, then People, and set their role to admin. Admins can manage billing.',
      ),
    },
  },
  {
    id: 'cnv-chidi-reset-password',
    hole: 'how_to',
    name: 'Chidi Kovalenko',
    subject: 'Reset my password',
    body: 'I forgot my password, how do I reset it?',
    at: '2026-12-08T10:02:00Z',
    conf: 96,
    reply: {
      by: 'ami',
      at: '2026-12-08T10:03:00Z',
      body: REPLY(
        'Chidi',
        "on the sign-in page choose Forgot your password and we'll email you a link. It works for 15 minutes.",
      ),
    },
  },
  {
    id: 'cnv-asha-pause-timer',
    hole: 'how_to',
    name: 'Asha Ibarra',
    subject: 'Pause the timer',
    body: 'Is there a pause button on the timer?',
    at: '2026-12-08T09:36:00Z',
    conf: 95,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:37:00Z',
      body: REPLY(
        'Asha',
        'yes. Press the timer, then Pause, and it holds your place. Resume picks up where you stopped.',
      ),
    },
  },
  {
    id: 'cnv-selma-track-phone',
    hole: 'how_to',
    name: 'Selma Valdez',
    subject: 'Track time from my phone',
    body: 'Thanks. One more thing: does this work for contractors too?',
    at: '2026-12-08T09:31:00Z',
    conf: 94,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:32:00Z',
      body: REPLY(
        'Selma',
        'yes, open Bird Seed in your phone browser and sign in. The timer and timesheets work the same, and contractors use them too.',
      ),
    },
  },
  {
    id: 'cnv-fabio-share-report',
    hole: 'how_to',
    name: 'Fabio Strand',
    subject: 'Share a report with a client',
    body: 'How do I share a report with a client?',
    at: '2026-12-08T09:30:00Z',
    conf: 93,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:31:00Z',
      body: REPLY(
        'Fabio',
        "open the report, choose Share, and pick the client's email. They get a read-only link that needs no account.",
      ),
    },
  },
  {
    id: 'cnv-naomi-exports',
    hole: 'how_to',
    name: 'Naomi Rowntree',
    subject: 'Where are my exports?',
    body: 'I pressed Export but I cannot find the file. Where do my exports go?',
    at: '2026-12-08T09:28:00Z',
    conf: 92,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:30:00Z',
      body: REPLY(
        'Naomi',
        "your exports go to the Downloads folder on your computer. The Downloads page in Bird Seed also lists every export you've made.",
      ),
    },
  },
  {
    id: 'cnv-ilse-merge-projects',
    hole: 'how_to',
    name: 'Ilse Okafor',
    subject: 'Merge two projects',
    body: 'We made two projects for the same client, can they be merged?',
    at: '2026-12-08T08:52:00Z',
    conf: 91,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:53:00Z',
      body: REPLY(
        'Ilse',
        'yes. Open one of the projects, choose Merge, and pick the other. Every entry moves over and the empty project disappears.',
      ),
    },
  },
  {
    id: 'cnv-anselm-hourly-rate',
    hole: 'how_to',
    name: 'Anselm Radcliffe',
    subject: 'Set an hourly rate per project',
    body: 'Thanks. One more thing: does this work for contractors too?',
    at: '2026-12-08T08:48:00Z',
    conf: 90,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:49:00Z',
      body: REPLY(
        'Anselm',
        'yes. Open the project, choose Settings, then Rate, and set the hourly rate. Contractors on the project use it too.',
      ),
    },
  },
  {
    id: 'cnv-saoirse-hours-reminder',
    hole: 'how_to',
    name: 'Saoirse Okafor',
    subject: 'Set a weekly hours reminder',
    body: 'Thanks. One more thing: does this work for contractors too?',
    at: '2026-12-08T08:48:00Z',
    conf: 89,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:49:00Z',
      body: REPLY(
        'Saoirse',
        'yes. Open Settings, then Reminders, and pick a day and time. Everyone on the workspace, contractors included, gets the reminder.',
      ),
    },
  },
  {
    id: 'cnv-vera-import-spreadsheet',
    hole: 'how_to',
    name: 'Vera Gentile',
    subject: 'Import entries from a spreadsheet',
    body: 'Can I import time entries from a spreadsheet?',
    at: '2026-12-08T08:46:00Z',
    conf: 88,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:47:00Z',
      body: REPLY(
        'Vera',
        'yes. Open a project, choose Import, and upload the spreadsheet. We match the columns and show you a preview before anything is saved.',
      ),
    },
  },
  {
    id: 'cnv-abel-archive-project',
    hole: 'how_to',
    name: 'Abel Tennant',
    subject: 'Archive a finished project',
    body: 'How do I archive a project that is finished?',
    at: '2026-12-08T08:35:00Z',
    conf: 90,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:36:00Z',
      body: REPLY(
        'Abel',
        'open the project, choose Settings, then Archive. It leaves your active list and every entry stays in your reports.',
      ),
    },
  },
  {
    id: 'cnv-calla-edit-entry',
    hole: 'how_to',
    name: 'Calla Rowntree',
    subject: 'Edit a time entry',
    body: 'I logged hours on the wrong day, can I edit the entry?',
    at: '2026-12-08T07:57:00Z',
    conf: 89,
    reply: {
      by: 'ami',
      at: '2026-12-08T07:58:00Z',
      body: REPLY(
        'Calla',
        'yes. Open the entry in your timesheet, change the day or the hours, and save. Invoices that already went out keep their numbers.',
      ),
    },
  },
  {
    id: 'cnv-jarek-send-invoice',
    hole: 'how_to',
    name: 'Jarek Strand',
    subject: 'Send an invoice to a client',
    body: 'How do I send an invoice to one of my clients?',
    at: '2026-12-08T07:51:00Z',
    conf: 88,
    reply: {
      by: 'ami',
      at: '2026-12-08T07:52:00Z',
      body: REPLY(
        'Jarek',
        'open Invoices, choose New invoice, and pick the client. Press Send and they get it by email with a link to pay.',
      ),
    },
  },
  {
    id: 'cnv-yara-download-invoices',
    hole: 'how_to',
    name: 'Yara Rowntree',
    subject: 'Download all my invoices',
    body: 'How can I download every invoice from this year?',
    at: '2026-12-08T07:03:00Z',
    conf: 87,
    reply: {
      by: 'ami',
      at: '2026-12-08T07:04:00Z',
      body: REPLY(
        'Yara',
        'open Invoices, choose Export, and pick this year. One file arrives with every invoice and its receipt.',
      ),
    },
  },
  {
    id: 'cnv-emre-rename-project',
    hole: 'how_to',
    name: 'Emre Dunmore',
    subject: 'Rename a project',
    body: 'Thanks. One more thing: does this work for contractors too?',
    at: '2026-12-08T06:33:00Z',
    conf: 89,
    reply: {
      by: 'ami',
      at: '2026-12-08T06:34:00Z',
      body: REPLY(
        'Emre',
        'yes. Open the project, choose Settings, then Name, and type the new one. Reports and invoices use the new name right away.',
      ),
    },
  },
  {
    id: 'cnv-pablo-currency',
    hole: 'how_to',
    name: 'Pablo Kettering',
    subject: 'Change the invoice currency',
    body: 'Can invoices be in euros instead of dollars?',
    at: '2026-12-08T06:19:00Z',
    conf: 88,
    reply: {
      by: 'ami',
      at: '2026-12-08T06:20:00Z',
      body: REPLY(
        'Pablo',
        'yes. Open Settings, then Invoices, and choose the currency. New invoices use euros; ones already sent stay as they were.',
      ),
    },
  },
  {
    id: 'cnv-otti-tax-rate',
    hole: 'how_to',
    name: 'Otti Tennant',
    subject: 'Add a tax rate to invoices',
    body: 'Where can I add tax to my invoices?',
    at: '2026-12-08T06:13:00Z',
    conf: 87,
    reply: {
      by: 'ami',
      at: '2026-12-08T06:14:00Z',
      body: REPLY(
        'Otti',
        'open Settings, then Invoices, then Tax, and add the rate. It applies to new invoices automatically.',
      ),
    },
  },
  {
    id: 'cnv-bryn-change-email',
    hole: 'how_to',
    name: 'Bryn Yardley',
    subject: 'Change my email',
    body: 'How do I change the email address on my account?',
    at: '2026-12-08T05:58:00Z',
    conf: 86,
    reply: {
      by: 'ami',
      at: '2026-12-08T05:59:00Z',
      body: REPLY(
        'Bryn',
        "open your account menu, choose Profile, and type the new address. We'll email it once to confirm it's yours.",
      ),
    },
  },
  // --- Bug: 6 named of 12 (W-12); the other 6 are the Login loop flock ------
  {
    id: 'cnv-lior-logo-paste',
    hole: 'bug',
    name: 'Lior Sefton',
    subject: 'Logo paste ignored by the new editor',
    body: 'Cannot paste a logo into an invoice note, the new editor ignores it.',
    at: '2026-12-08T09:40:00Z',
    conf: 91,
    draft: {
      body: "Hi Lior, sorry about that. Pasting images into the new editor fails, and a fix is in review. Until it ships, use the paper clip button to attach the logo instead. I'll write here the moment the fix is live.",
    },
  },
  {
    id: 'cnv-zane-image-paste',
    hole: 'bug',
    name: 'Zane Yamamoto',
    subject: 'Image paste broken in the new editor',
    body: 'Image paste is broken in the new invoice editor.',
    at: '2026-12-08T09:05:00Z',
    conf: 90,
    draft: {
      body: "Hi Zane, thanks for the report. Image paste is broken in the new editor, and the fix is in review now. Until it ships, the paper clip button still attaches images. I'll write here when it's fixed.",
    },
  },
  {
    id: 'cnv-perrin-screenshot-paste',
    hole: 'bug',
    name: 'Perrin Novak',
    subject: 'Screenshot paste does nothing in invoices',
    body: 'Pasting a screenshot into an invoice does nothing since the new editor.',
    at: '2026-12-08T08:15:00Z',
    conf: 92,
    draft: {
      body: "Hi Perrin, that's the same editor paste bug several teams have hit. A fix is in review. Until it ships, please attach the screenshot with the paper clip button. I'll write here when the fix is live.",
    },
  },
  {
    id: 'cnv-eero-paste-invoices',
    hole: 'bug',
    name: 'Eero Salazar',
    subject: "Can't paste images into invoices",
    body: "Can't paste images into invoices",
    at: '2026-12-08T07:20:00Z',
    conf: 89,
    draft: {
      body: "Hi Eero, sorry about that. Pasting images into invoices is broken in the new editor and a fix is in review. The paper clip button still works in the meantime. I'll write here the moment it's fixed.",
    },
  },
  {
    id: 'cnv-zora-pdf-cut-off',
    hole: 'bug',
    name: 'Zora Faulkner',
    subject: 'Invoice PDF cuts off the last line',
    body: 'The last line item is cut off in the PDF of our latest invoice.',
    at: '2026-12-08T08:05:00Z',
    conf: 58,
  },
  {
    id: 'cnv-sunniva-timer-running',
    hole: 'bug',
    name: 'Sunniva Abernathy',
    subject: 'Timer keeps running after I stop it',
    body: 'I pressed stop on the timer and it kept counting for another hour.',
    at: '2026-12-07T14:50:00Z',
    conf: 84,
  },
  // --- Urgent: 2 (W-12) ------------------------------------------------------
  {
    id: 'cnv-chidi-timesheets-vanished',
    hole: 'urgent',
    name: 'Chidi Nakagawa',
    subject: 'Timesheets vanished after the sync',
    body: "All of last week's timesheets are gone after the overnight sync. This is urgent, we invoice today.",
    at: '2026-12-08T09:33:00Z',
    conf: 88,
  },
  {
    id: 'cnv-clio-locked-out',
    hole: 'urgent',
    name: 'Clio Winslow',
    subject: 'Whole team locked out',
    body: 'Nobody on our team of 15 can sign in since 8 this morning. We have a client deadline today.',
    at: '2026-12-08T08:12:00Z',
    conf: 90,
  },
  // --- Kind words: 5 (W-12) --------------------------------------------------
  {
    id: 'cnv-edda-thanks-team',
    hole: 'kind_words',
    name: 'Edda Bellweather',
    subject: 'Thanks to the whole team',
    body: 'Thanks to the whole team for the new invoice layout, our clients love it.',
    at: '2026-12-08T10:10:00Z',
    conf: 96,
    reply: {
      by: 'ami',
      at: '2026-12-08T10:11:00Z',
      body: REPLY(
        'Edda',
        "thank you, that made the team's morning. I've shared it in our wins channel.",
      ),
    },
  },
  {
    id: 'cnv-luz-great-support',
    hole: 'kind_words',
    name: 'Luz Yardley',
    subject: 'Great support',
    body: 'Just wanted to say your support has been wonderful.',
    at: '2026-12-08T09:20:00Z',
    conf: 95,
    reply: {
      by: 'ami',
      at: '2026-12-08T09:21:00Z',
      body: REPLY('Luz', "thank you kindly. I've shared your note with the whole team."),
    },
  },
  {
    id: 'cnv-agnes-best-timesheets',
    hole: 'kind_words',
    name: 'Agnes Okonkwo',
    subject: "Best timesheets I've used",
    body: "This is the best timesheet tool I've used in ten years of freelancing.",
    at: '2026-12-08T08:40:00Z',
    conf: 94,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:41:00Z',
      body: REPLY('Agnes', "what a note to wake up to, thank you. I've shared it with the team."),
    },
  },
  {
    id: 'cnv-elodie-quick-answer',
    hole: 'kind_words',
    name: 'Elodie Sandoval',
    subject: 'Thank you for the quick answer',
    body: 'Thank you for the quick answer yesterday, it fixed everything.',
    at: '2026-12-08T08:00:00Z',
    conf: 93,
    reply: {
      by: 'ami',
      at: '2026-12-08T08:01:00Z',
      body: REPLY('Elodie', "glad it's all working. Thanks for writing back to say so."),
    },
  },
  {
    id: 'cnv-hallie-saved-launch',
    hole: 'kind_words',
    name: 'Hallie Grimaldi',
    subject: 'You saved my launch',
    body: 'You saved my launch. The invoice fix came exactly when we needed it, thank you!',
    at: '2026-12-08T07:15:00Z',
    conf: 92,
    reply: {
      by: 'ami',
      at: '2026-12-08T07:16:00Z',
      body: REPLY('Hallie', "congratulations on the launch. I've shared your note with the team."),
    },
  },
  // --- Needs a human: 3, with Ami's handoff notes (W-34 to W-36) -------------
  {
    id: 'cnv-viktor-renewal-terms',
    hole: 'needs_a_human',
    name: 'Viktor Elmgren',
    company: 'Tidewater Partners',
    email: 'viktor.elmgren@tidewater.example',
    plan: 'studio',
    seats: 12,
    since: '2025-01-01',
    renews: '2026-12-01',
    subject: 'Changing our renewal terms',
    body: "Hi, our renewal is coming up on December 1st. Before we sign again we'd like to talk about a two-year term, and whether the contract can include a clause about where our data is stored. Who should I speak to?",
    at: '2026-12-08T10:05:00Z',
    conf: 89,
    // W-39: the emulated send rides the Gmail double's scripted inbox.
    externalThreadId: 'thread-renewal-terms',
    loopIn: 'marisol',
    handoff: {
      reason: 'contract_question',
      rule: 'House rule: anything legal or about contracts goes to a human. Ami did not discuss terms or prices.',
      facts:
        'Studio plan, 12 seats, $348 a month. Renews December 1. Customer since January 2025, no open problems.',
      worth:
        'Data storage clauses are part of the Agency plan. Marisol handled the last two-year deal in September.',
      holdingAt: '2026-12-08T10:06:00Z',
      holdingBody:
        "Hi Viktor, thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Wren with everything you've said. You'll hear from her today.",
    },
  },
  {
    id: 'cnv-paola-data-deletion',
    hole: 'needs_a_human',
    name: 'Paola Benedetti',
    subject: 'Second time asking about data deletion',
    body: 'This is the second time I am asking about deleting our data, and nobody has answered me yet. Please write back today.',
    at: '2026-12-08T09:22:00Z',
    conf: 87,
    // W-39: the emulated send rides the Gmail double's scripted inbox.
    externalThreadId: 'thread-data-deletion',
    handoff: {
      reason: 'upset_twice',
      rule: 'House rule: if someone is upset twice, hand over and say so. Ami did not reply on its own.',
      facts:
        'Their first message about deleting data arrived December 1 and got no answer. No data has been deleted.',
      worth: 'A same-day reply from Wren matters more than a complete answer here.',
      // W-40: the angry-second-time path gets the same holding reply the
      // ask-for-a-person path (Viktor) sends, naming who will answer.
      holdingAt: '2026-12-08T09:23:00Z',
      holdingBody:
        "Hi Paola, I'm sorry our first reply never reached you. I've passed your data deletion request to Wren, who will write back to you today.",
    },
  },
  {
    id: 'cnv-emeka-security-questionnaire',
    hole: 'needs_a_human',
    name: 'Emeka Nwosu',
    subject: 'Can you fill in our security questionnaire?',
    body: 'Our procurement team needs a completed security questionnaire before we can renew. Can you fill in the attached form?',
    at: '2026-12-07T13:10:00Z',
    conf: 82,
    // W-39: the emulated send rides the Gmail double's scripted inbox.
    externalThreadId: 'thread-security-questionnaire',
    handoff: {
      reason: 'legal_and_security',
      rule: 'House rule: anything legal or about contracts goes to a human. Ami did not open the attachment.',
      facts:
        'The questionnaire came as an attachment and no one has answered it yet. Their renewal depends on it.',
      worth: 'Ingrid signs these. The last one took a day to turn around.',
      // W-40: the same class of gap PR #82 closed for Paola — every handoff
      // holds the customer with a reply that names who will follow up.
      holdingAt: '2026-12-07T13:11:00Z',
      holdingBody:
        "Hi Emeka, thanks for sending the questionnaire. Security forms are handled personally by our team, so I've passed this to Wren with everything you've attached. You'll hear from her today.",
    },
  },
  // --- Done, sent by Wren (the Done filter, W-14) ----------------------------
  {
    id: 'cnv-otti-cancel-refund',
    hole: 'needs_a_human',
    name: 'Otti Galloway',
    subject: 'Cancel and refund the whole year',
    body: 'We are shutting the business down. Please cancel our plan and refund the year we paid.',
    at: '2026-12-08T08:20:00Z',
    status: 'done',
    conf: 78,
    reply: {
      by: 'wren',
      at: '2026-12-08T08:30:00Z',
      body: REPLY(
        'Otti',
        "I'm sorry to hear it. I've cancelled the plan and refunded the year in full; the money reaches your card in 3 to 5 business days.",
      ),
    },
  },
  {
    id: 'cnv-calla-terms-lawyer',
    hole: 'needs_a_human',
    name: 'Calla Gentile',
    subject: 'Terms of service question for our lawyer',
    body: 'Our lawyer has a question about section 7 of your terms of service. Can someone qualified answer it?',
    at: '2026-12-08T07:35:00Z',
    status: 'done',
    conf: 80,
    reply: {
      by: 'wren',
      at: '2026-12-08T07:50:00Z',
      body: REPLY(
        'Calla',
        "I've answered your lawyer's question by email and copied you. Anything further, they can reach me directly.",
      ),
    },
  },
  {
    id: 'cnv-adrian-data-agreement',
    hole: 'needs_a_human',
    name: 'Adrian Sefton',
    subject: 'Can you sign our data processing agreement?',
    body: 'Before we renew, our legal team needs our data processing agreement signed by both sides.',
    at: '2026-12-08T06:55:00Z',
    status: 'done',
    conf: 76,
    reply: {
      by: 'wren',
      at: '2026-12-08T07:10:00Z',
      body: REPLY(
        'Adrian',
        'signed and countersigned; the copy is on its way back to your legal team now. Nothing else is needed from you.',
      ),
    },
  },
];

/** The flocks (flocks page, K-1): three in the air, two landed this month. */
export const FLOCKS = [
  {
    id: 'flock-safari-export',
    title: 'Export to CSV fails on Safari',
    // Precomputed from fingerprintFromText(title) (K-5): a new message with
    // the same words auto-joins the open flock. Kept as literals because
    // the seed's data layer does not import from core.
    fingerprint: 'csv export fails safari',
    status: 'in_the_air',
    since: '2026-12-07',
    landedAt: null,
    issue: { repo: 'birdseed/app', number: 212, status: 'in_review' },
    returnFlight: {
      armed: true,
      notePreview:
        'Hi Maria, on Monday you told us the Export button did nothing in Safari. The fix went live a few minutes ago. Thanks for flagging it, and sorry for the wait.',
    },
    // The three people the landing page quotes; the rest are generated.
    quotedMembers: [
      { name: 'Maria Vega', body: 'Export button does nothing??' },
      { name: 'Tobias Lindqvist', body: 'CSV download broken on my Mac' },
      { name: 'Aiko Tanaka', body: "Can't export since yesterday" },
    ],
    memberCount: 41,
    // The prototype's flock screen draws "29 teams" beside 41 people
    // (flock.html): 29 distinct companies across the 41 members.
    teamCount: 29,
    allAnswered: true,
  },
  {
    id: 'flock-dark-mode',
    title: 'Dark mode, please',
    fingerprint: 'dark mode please',
    status: 'in_the_air',
    since: '2026-09-30',
    landedAt: null,
    issue: null,
    returnFlight: null,
    // Nell Abara is member 1, so the customer panel's Earlier rows can
    // link her dark-mode report into the flock (answer.html).
    quotedMembers: [{ name: 'Nell Abara', body: 'Dark mode, please' }],
    memberCount: 9,
    teamCount: 9,
    allAnswered: true,
  },
  {
    id: 'flock-login-loop',
    title: 'Login loop on mobile',
    fingerprint: 'login loop mobile',
    status: 'in_the_air',
    since: '2026-12-07',
    landedAt: null,
    issue: { repo: 'birdseed/app', number: 219, status: 'investigating' },
    returnFlight: { armed: true, notePreview: null },
    quotedMembers: [],
    memberCount: 6,
    // The login-loop detail screen is not drawn in the prototype; one team
    // per person keeps it consistent with the drawn flocks.
    teamCount: 6,
    allAnswered: false,
  },
  {
    id: 'flock-vat-number',
    title: 'Invoices missing the VAT number',
    fingerprint: 'invoices missing vat number',
    status: 'landed',
    since: '2026-10-10',
    landedAt: '2026-10-29',
    issue: null,
    returnFlight: { armed: true, notePreview: null },
    quotedMembers: [],
    memberCount: 14,
    teamCount: 14,
    allAnswered: true,
  },
  {
    id: 'flock-slack-notifications',
    title: 'Slack notifications arriving twice',
    fingerprint: 'slack notifications arriving twice',
    status: 'landed',
    since: '2026-10-15',
    landedAt: '2026-10-21',
    issue: null,
    // Wren told all 8 by hand, before Return flight existed (flocks page).
    returnFlight: null,
    quotedMembers: [],
    memberCount: 8,
    teamCount: 8,
    allAnswered: true,
  },
] as const;

/**
 * Company names for the generated flock members (K-4): the prototype's flock
 * screens draw a teams chip counting distinct companies ("29 teams" on the
 * Safari flock, "9 teams" on Dark mode, "14 teams" on the VAT flock, "8
 * teams" on Slack notifications). Each flock's `teamCount` says how many
 * distinct companies its members must name; the pool below is longer than
 * any of them and deliberately avoids the drawn companies (Fieldnote
 * Studio, Copperleaf Design, Tidewater Partners) so a quoted member's
 * existing company never collides inside its flock.
 */
export const FLOCK_MEMBER_COMPANIES = [
  'Bramblewood Labs',
  'Cinder Peak Software',
  'Driftwood Digital',
  'Emberline Systems',
  'Foxglove Apps',
  'Granite Bay Software',
  'Hollow Oak Studio',
  'Iris Analytics',
  'Juniper Stack',
  'Kestrel Cloud',
  'Lumen Field Software',
  'Maple Row Digital',
  'Northwind Tools',
  'Oxbow Labs',
  'Pinnacle Pixel',
  'Quarryside Software',
  'Rushlight Systems',
  'Sablewood Digital',
  'Thistledown Apps',
  'Umbra Works',
  'Vervain Software',
  'Wrenfield Digital',
  'Yarrow Systems',
  'Zephyr Code',
  'Aldergate Studio',
  'Birchwood Beta',
  'Cobalt Larch',
  'Dunlin Software',
  'Elderflower Apps',
];

/** Ami's hunch (K-2): the four paste bugs, not yet a flock. */
export const HUNCH = {
  fingerprint: 'paste-images-invoices',
  sampleSize: 4,
  conversationIds: [
    'cnv-lior-logo-paste',
    'cnv-zane-image-paste',
    'cnv-perrin-screenshot-paste',
    'cnv-eero-paste-invoices',
  ],
} as const;

/** The workspace's own subscription (billing page): Flock, 5 seats, $29 each. */
export const SUBSCRIPTION = {
  plan: 'flock',
  seatCount: 5,
  priceCents: 14500,
  currentPeriodEnd: '2026-12-18',
  card: { brand: 'visa', last4: '4242' },
  invoices: [{ date: '2026-11-18' }, { date: '2026-10-18' }, { date: '2026-09-18' }],
} as const;

/**
 * The team's notes to the people who make Pigeon (W-81, flock prototype's
 * feedback-list state "three notes from the team, newest first, drawn for
 * dec7"): drawn copy verbatim, with the prototype's statuses and times
 * ("today at 9:40" is the demo day; Dec 3 and Nov 26 keep their drawn dates).
 * Statuses are the makers' answer, set out of band, not by the app.
 */
export const FEEDBACK_NOTES = [
  {
    key: 'kwame',
    body: 'Let us snooze a whole flock, not just one conversation.',
    status: 'received',
    at: '2026-12-08T09:40:00Z',
  },
  {
    key: 'teo',
    body: 'A way to see which pigeonhole a message moved from would help when Ami re-sorts.',
    status: 'planned',
    at: '2026-12-03T12:00:00Z',
  },
  {
    key: 'wren',
    body: 'The chat launcher covered our own Help button on small phones.',
    status: 'fixed',
    at: '2026-11-26T12:00:00Z',
  },
] as const;
