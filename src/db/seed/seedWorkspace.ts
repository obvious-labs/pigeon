/**
 * The Bird Seed demo workspace builder (Q-6).
 *
 * Recipe for a stranger:
 *   pnpm db:seed   — creates the demo workspace in an empty database
 *   pnpm db:reset  — wipes every table and seeds it again, in seconds
 *
 * What it creates: one workspace, "Bird Seed" (support@birdseed.example),
 * with its five team members, the eight built-in pigeonholes, the six
 * connected connectors, its own Flock subscription, three in-the-air and two
 * landed flocks, Ami's hunch, three house rules, and 129 conversations (61
 * open in the seven inbox pigeonholes, Malin snoozed, 3 done, 64 shooed,
 * plus the answered members of the flocks and a little customer history).
 * Every drawn person, count and amount from the prototypes is exact: Inbox
 * 61, Flocks 3, Ami 6 drafts, Connectors 6 of 6, Bug 12, Billing 7, How-to
 * 23, Feature request 9, Urgent 2, Needs a human 3, Kind words 5, Shooed 64,
 * the $58.00 refund draft, and the $145.00 monthly invoices.
 *
 * The seed writes through the typed tables of src/db/schema (the same tables
 * the data-access layer reads) and pins no environment: it takes a database
 * handle, so tests run it on PGlite and the CLI runs it on Postgres. It is
 * itself a checker mechanism (decision 0010): runnable on demand, outside
 * production.
 */
import { sql } from 'drizzle-orm';

import { member, organization, user } from '@/db/schema/auth';
import { chatWidgetSite, connector, slackChannel } from '@/db/schema/connectors';
import {
  flock,
  flockHunch,
  flockIssue,
  flockMember,
  flockReturnFlight,
  flockReturnFlightNote,
  houseRule,
} from '@/db/schema/flocks';
import { invoice, paymentCard, subscription } from '@/db/schema/billing';
import {
  activityLog,
  amiDecision,
  amiDraft,
  amiFact,
  conversation,
  customer,
  handoff,
  message,
  pigeonhole,
} from '@/db/schema/inbox';
import { feedbackNote } from '@/db/schema/connectors';
import type { AnyDb } from '@/data-access/types';
import {
  CHAT_WIDGET_SITES,
  CONNECTORS,
  CONVERSATIONS,
  FEEDBACK_NOTES,
  FLOCKS,
  HUNCH,
  HOUSE_RULES,
  PIGEONHOLES,
  SHARED_SLACK_CHANNELS,
  SUBSCRIPTION,
  TEAM,
  FLOCK_MEMBER_COMPANIES,
  type PigeonholeKey,
} from './data';

const ORGANIZATION_ID = 'org-birdseed';

export interface SeedSummary {
  organization: string;
  users: number;
  pigeonholes: number;
  customers: number;
  conversations: number;
  messages: number;
  drafts: number;
  flocks: number;
  flockMembers: number;
  connectors: number;
  activityEntries: number;
  feedbackNotes: number;
}

// --- small pure helpers ------------------------------------------------------

/** Parse a fixed ISO timestamp so every seeded time is deterministic. */
function at(iso: string): Date {
  return new Date(iso);
}

/**
 * The demo's one live-clock-dependent time: queue membership reads
 * `snoozedUntil` against now (W-17), so a fixed date goes stale the moment
 * the wall clock passes it — the W-12 count reads 62 on every fresh seed
 * after that (found 2026-12-09 09:20 UTC). Keep the demo's semantics
 * ("snoozed until 9 AM UTC") and roll the pinned date forward whole days
 * until it is again in the future; every other seeded time stays fixed.
 */
function snoozeAt(iso: string, now: Date): Date {
  const target = at(iso);
  while (target <= now) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target;
}

/** A timestamp on the demo day, at whole hours and minutes UTC. */
function onDay(day: string, hours: number, minutes = 0): Date {
  return new Date(
    `${day}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00Z`,
  );
}

const FIRST_NAMES = [
  'Marta',
  'Ivan',
  'Priya',
  'Diego',
  'Sana',
  'Lena',
  'Omar',
  'Nina',
  'Tomas',
  'Ruth',
  'Jules',
  'Karin',
  'Petra',
  'Silas',
  'Noor',
  'Elias',
  'Maeve',
  'Bruno',
  'Talia',
  'Hugo',
  'Freya',
  'Dario',
  'Solveig',
  'Mateo',
];
const LAST_NAMES = [
  'Hartley',
  'Voss',
  'Marchetti',
  'Ostrowski',
  'Delacroix',
  'Bergstrom',
  'Nakamura',
  'Whitfield',
  'Osei',
  'Kowalczyk',
  'Ferreira',
  'Lindgren',
  'Amari',
  'Novacek',
  'Castellane',
  'Ivarsson',
];

/** A deterministic, unique name for generated customer number i. */
function generatedName(i: number): string {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${first} ${last}`;
}

function customerEmail(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@customer.example`;
}

function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** A Record lookup that fails loudly instead of seeding undefined (noUncheckedIndexedAccess). */
function lookup<T>(map: Record<string, T>, key: string, what: string): T {
  const value = map[key];
  if (value === undefined) {
    throw new Error(`seed data is missing an entry for ${what} ${key}`);
  }
  return value;
}

/** Pick list[i modulo length], failing loudly on an empty list. */
function pickEvery<T>(list: T[], i: number): T {
  const value = list[i % list.length];
  if (value === undefined) {
    throw new Error('seed data list must not be empty');
  }
  return value;
}

/**
 * Unwrap the rows of a raw `db.execute` result. The two drivers disagree on
 * the shape: PGlite resolves to `{ rows }`, postgres-js to the row array
 * itself (a RowList). Normalizing here keeps truncateAll driver-agnostic.
 */
export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) {
    return result as T[];
  }
  const wrapped = result as { rows?: unknown } | null | undefined;
  if (Array.isArray(wrapped?.rows)) {
    return wrapped.rows as T[];
  }
  throw new Error('db.execute returned an unrecognized result shape');
}

/** Wipe every table, so a reset puts any workspace back in seconds. */
async function truncateAll(db: AnyDb): Promise<void> {
  const result = await db.execute(sql`select tablename from pg_tables where schemaname = 'public'`);
  const tables = rowsOf<{ tablename: string }>(result).map((r) => `"${r.tablename}"`);
  if (tables.length === 0) {
    return;
  }
  await db.execute(sql.raw(`truncate table ${tables.join(', ')} cascade`));
}

// --- the builder -------------------------------------------------------------

/**
 * Fill an empty database with the demo workspace. With an empty database it
 * is idempotent by construction; to redo it, truncate first (resetWorkspace).
 */
export async function seedWorkspace(db: AnyDb): Promise<SeedSummary> {
  // Workspace and team (W-5: a workspace named after the company).
  await db.insert(organization).values({
    id: ORGANIZATION_ID,
    name: 'Bird Seed',
    slug: 'bird-seed',
    supportAddress: 'support@birdseed.example',
    // Setup finished: the demo workspace is past "Release Ami" (W-10).
    setupFinishedAt: onDay('2026-11-20', 9, 0),
  });
  await db.insert(user).values(
    TEAM.map((t) => ({
      id: `usr-${t.key}`,
      name: t.name,
      email: `${t.name.toLowerCase().replace(/[^a-z]+/g, '.')}@birdseed.example`,
      emailVerified: true,
    })),
  );
  await db.insert(member).values(
    TEAM.map((t) => ({
      id: `mem-${t.key}`,
      organizationId: ORGANIZATION_ID,
      userId: `usr-${t.key}`,
      role: t.role,
      jobTitle: t.title,
    })),
  );

  // Pigeonholes (W-8), in sidebar order.
  await db.insert(pigeonhole).values(
    PIGEONHOLES.map((h, i) => ({
      id: `ph-${h.key}`,
      organizationId: ORGANIZATION_ID,
      name: h.name,
      nameKey: h.key.replace(/_/g, '-'),
      description: h.description,
      ownerId: h.owner ? `usr-${h.owner}` : null,
      autonomy: h.autonomy,
      color: h.color,
      sortOrder: i,
      isBuiltIn: true,
    })),
  );

  // Connectors, all six connected (W-50), plus the widget's allowed sites.
  // The prototype's manage dialog draws the provenance line: "Connected
  // Sep 14, 9:05 AM by Wren."
  await db.insert(connector).values(
    CONNECTORS.map((c) => ({
      id: `cnx-${c.kind}`,
      organizationId: ORGANIZATION_ID,
      kind: c.kind,
      state: c.state,
      scopes: c.scopes,
      externalAccount: c.externalAccount,
      widgetKey: c.kind === 'chat_widget' ? 'wk-demo-birdseed' : null,
      lastSyncedAt: c.kind === 'notion' ? onDay('2026-12-08', 10, 40) : null,
      connectedById: 'usr-wren',
      createdAt: onDay('2026-09-14', 9, 5),
    })),
  );
  await db.insert(chatWidgetSite).values(
    CHAT_WIDGET_SITES.map((origin, i) => ({
      id: `cws-${i}`,
      connectorId: 'cnx-chat_widget',
      organizationId: ORGANIZATION_ID,
      origin,
    })),
  );
  await db.insert(slackChannel).values(
    SHARED_SLACK_CHANNELS.map((channel) => ({
      id: channel.id,
      organizationId: ORGANIZATION_ID,
      connectorId: 'cnx-slack',
      channelId: channel.channelId,
      name: channel.name,
      company: channel.company,
    })),
  );

  // House rules (W-44).
  await db.insert(houseRule).values(
    HOUSE_RULES.map((text, i) => ({
      id: `rule-${i}`,
      organizationId: ORGANIZATION_ID,
      text,
      createdById: 'usr-wren',
      createdAt: onDay('2026-12-01', 9, 0),
    })),
  );

  // Customers and conversations. Drawn rows come from the roster; the
  // generated ones (flock members, history, shooed) never contradict a
  // drawn count.
  interface CustomerRow {
    id: string;
    organizationId: string;
    name: string;
    email: string;
    company: string | null;
    plan: string | null;
    seats: number | null;
    /** The newest rating word (answer.html's "Last rating" row). */
    lastRating: string | null;
    /** The customer panel's Connected rows (answer.html). */
    connectedAccounts: { label: string; value: string }[];
    customerSince: Date | null;
    renewsOn: Date | null;
    createdAt: Date;
  }
  const customers = new Map<string, CustomerRow>();
  const customerKey = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');

  function ensureCustomer(spec: {
    name: string;
    company?: string;
    email?: string;
    plan?: string;
    seats?: number;
    rating?: string;
    connected?: { label: string; value: string }[];
    since?: string;
    renews?: string;
    firstAt: Date;
  }): CustomerRow {
    const key = customerKey(spec.name);
    const existing = customers.get(key);
    if (existing) {
      return existing;
    }
    const row: CustomerRow = {
      id: `cus-${key}`,
      organizationId: ORGANIZATION_ID,
      name: spec.name,
      email: spec.email ?? customerEmail(spec.name),
      company: spec.company ?? null,
      plan: spec.plan ?? null,
      seats: spec.seats ?? null,
      lastRating: spec.rating ?? null,
      connectedAccounts: spec.connected ?? [],
      customerSince: spec.since ? at(spec.since) : null,
      renewsOn: spec.renews ? at(spec.renews) : null,
      createdAt: spec.since ? at(spec.since) : spec.firstAt,
    };
    customers.set(key, row);
    return row;
  }

  interface BuiltConversation {
    id: string;
    hole: PigeonholeKey;
    customerId: string;
    subject: string;
    body: string;
    at: Date;
    status: 'needs_you' | 'waiting_on_customer' | 'done';
    conf: number | null;
    snoozedUntil: Date | null;
    lastMessageAt: Date;
    /** W-34's reason chip, set only on Needs a human conversations. */
    handoffReason?: 'contract_question' | 'upset_twice' | 'legal_and_security' | null;
  }
  const conversationRows: (typeof conversation.$inferInsert)[] = [];
  const messageRows: (typeof message.$inferInsert)[] = [];
  const draftRows: (typeof amiDraft.$inferInsert)[] = [];
  const factRows: (typeof amiFact.$inferInsert)[] = [];
  const decisionRows: (typeof amiDecision.$inferInsert)[] = [];
  const handoffRows: (typeof handoff.$inferInsert)[] = [];
  const activityRows: (typeof activityLog.$inferInsert)[] = [];
  const flockMemberRows: (typeof flockMember.$inferInsert)[] = [];

  function buildConversation(input: BuiltConversation): void {
    conversationRows.push({
      id: input.id,
      organizationId: ORGANIZATION_ID,
      pigeonholeId: `ph-${input.hole}`,
      customerId: input.customerId,
      subject: input.subject,
      status: input.status,
      sortConfidence: input.conf,
      snoozedUntil: input.snoozedUntil,
      handoffReason: input.handoffReason ?? null,
      lastMessageAt: input.lastMessageAt,
      doneAt: input.status === 'done' ? input.lastMessageAt : null,
      createdAt: input.at,
    });
    // Every message was sorted by Ami on arrival (W-23).
    activityRows.push({
      id: `act-${input.id}-sorted`,
      organizationId: ORGANIZATION_ID,
      conversationId: input.id,
      action: 'sorted',
      detail: input.conf === null ? null : `Sorted by Ami, ${input.conf} percent sure.`,
      actorType: 'ami',
      createdAt: input.at,
    });
  }

  function addIncoming(id: string, body: string, atDate: Date, externalThreadId?: string): void {
    messageRows.push({
      id: `msg-${id}-in`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      direction: 'incoming',
      channel: 'gmail',
      body,
      externalThreadId: externalThreadId ?? null,
      createdAt: atDate,
    });
  }

  // 1. The drawn conversations, exactly as the prototypes show them.
  for (const spec of CONVERSATIONS) {
    const status = spec.status ?? 'needs_you';
    const arrival = at(spec.at);
    const customerId = ensureCustomer({
      name: spec.name,
      company: spec.company,
      email: spec.email,
      plan: spec.plan,
      seats: spec.seats,
      rating: spec.rating,
      connected: spec.connected,
      since: spec.since,
      renews: spec.renews,
      firstAt: arrival,
    }).id;
    const lastMessageAt = spec.reply ? at(spec.reply.at) : arrival;
    buildConversation({
      id: spec.id,
      hole: spec.hole,
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status,
      conf: spec.conf ?? null,
      snoozedUntil: spec.snoozedUntil ? snoozeAt(spec.snoozedUntil, new Date()) : null,
      lastMessageAt,
      handoffReason: spec.handoff?.reason ?? null,
    });
    addIncoming(spec.id, spec.body, arrival, spec.externalThreadId);

    // Ami's draft. Sent replies get a sent draft (W-32: sent once); the six
    // the prototypes count stay waiting for a person (W-12).
    const reply = spec.reply;
    if (reply?.by === 'ami') {
      draftRows.push({
        id: `draft-${spec.id}`,
        conversationId: spec.id,
        body: reply.body,
        status: 'sent',
        sentAt: at(reply.at),
        createdAt: new Date(arrival.getTime() + 60 * 1000),
      });
      decisionRows.push({
        id: `dec-${spec.id}`,
        draftId: `draft-${spec.id}`,
        autonomy: 'send',
        confidence: spec.conf ?? 90,
        actedOn: 'sent_alone',
        createdAt: at(reply.at),
      });
      messageRows.push({
        id: `msg-${spec.id}-out`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply.body,
        sentByType: 'ami',
        createdAt: at(reply.at),
      });
      activityRows.push({
        id: `act-${spec.id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'sent',
        actorType: 'ami',
        createdAt: at(reply.at),
      });
    }
    if (reply?.by === 'wren') {
      messageRows.push({
        id: `msg-${spec.id}-out`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply.body,
        sentByType: 'user',
        sentByUserId: 'usr-wren',
        createdAt: at(reply.at),
      });
      activityRows.push({
        id: `act-${spec.id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'sent',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: at(reply.at),
      });
    }
    if (spec.draft) {
      draftRows.push({
        id: `draft-${spec.id}`,
        conversationId: spec.id,
        body: spec.draft.body,
        refundAmountCents: spec.draft.refundCents ?? null,
        status: 'draft',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
      decisionRows.push({
        id: `dec-${spec.id}`,
        draftId: `draft-${spec.id}`,
        autonomy: 'ask_first',
        confidence: spec.conf ?? 90,
        actedOn: 'asked_first',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
      activityRows.push({
        id: `act-${spec.id}-drafted`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'drafted',
        actorType: 'ami',
        createdAt: new Date(arrival.getTime() + 2 * 60 * 1000),
      });
    }
    if (spec.handoff) {
      handoffRows.push({
        id: `hand-${spec.id}`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        theRule: spec.handoff.rule,
        theFacts: spec.handoff.facts,
        worthKnowing: spec.handoff.worth ?? null,
        holdingReplySentAt: at(spec.handoff.holdingAt),
        holdingReplyBody: spec.handoff.holdingBody,
        // W-38: the suggested teammate rides the handoff note ("Marisol,
        // suggested by Ami"); the loop-in act itself stays a person's move,
        // so the seed leaves conversation_loop_in empty.
        suggestedUserId: spec.loopIn ? `usr-${spec.loopIn}` : null,
        createdAt: arrival,
      });
      activityRows.push({
        id: `act-${spec.id}-handed-off`,
        organizationId: ORGANIZATION_ID,
        conversationId: spec.id,
        action: 'handed_off',
        actorType: 'ami',
        createdAt: arrival,
      });
      // Every handoff sends the holding reply exactly once (W-40): the
      // spec's holdingAt and holdingBody are required, so no handoff can
      // land in Needs a human without one.
      messageRows.push({
        id: `msg-${spec.id}-holding`,
        conversationId: spec.id,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: spec.handoff.holdingBody,
        sentByType: 'ami',
        createdAt: at(spec.handoff.holdingAt),
      });
    }
  }

  // Nell's draft facts (W-22): what Ami checked before writing a word,
  // worded as the prototype's evidence card writes them (answer.html).
  factRows.push(
    {
      id: 'fact-nell-duplicate',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'stripe',
      text: 'Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.',
    },
    {
      id: 'fact-nell-refund-policy',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'notion',
      text: 'Refund policy page: duplicate charges are refunded in full, no approval needed under $200.',
    },
    {
      id: 'fact-nell-history',
      draftId: 'draft-cnv-nell-duplicate-charge',
      source: 'gmail',
      text: 'No earlier billing problems. Customer since March 2025.',
    },
  );

  // 2. Flock member conversations (K-1, K-4, K-5). The login loop members
  // are the open Bug fill (4 arrived today: "Growing: 4 of the 6 arrived
  // today"); every other flock member has been answered and marked done,
  // which is why the queues stay at the prototype counts while the flock
  // counts stay true.
  const FLOCK_MEMBER_SUBJECTS: Record<string, string[]> = {
    'flock-safari-export': [
      'Export button does nothing??',
      'CSV download broken on my Mac',
      "Can't export since yesterday",
      'Export to CSV fails on Safari',
      'No CSV file when I press Export',
      'The export button does nothing in Safari',
    ],
    'flock-dark-mode': [
      'Dark mode, please',
      'Any plans for a dark theme?',
      'Dark mode would save my eyes',
      'Please add a dark theme',
    ],
    'flock-login-loop': [
      'Login loop on mobile',
      'Sign in bounces back to the start',
      'Cannot stay signed in on my phone',
      'Login page reloads forever',
    ],
    'flock-vat-number': [
      'Invoices missing the VAT number',
      'Our invoice has no VAT number',
      'Need the VAT number on receipts',
      'Invoice without VAT ID',
    ],
    'flock-slack-notifications': [
      'Slack notifications arriving twice',
      'Every Slack ping comes twice',
      'Duplicate notifications in Slack',
      'Getting two pings for one message',
    ],
  };
  const FLOCK_MEMBER_HOLES: Record<string, PigeonholeKey> = {
    'flock-safari-export': 'bug',
    'flock-dark-mode': 'feature_request',
    'flock-login-loop': 'bug',
    'flock-vat-number': 'billing',
    'flock-slack-notifications': 'bug',
  };
  const FLOCK_MEMBER_DAYS: Record<string, (i: number) => Date> = {
    'flock-safari-export': (i) => onDay('2026-12-07', 8 + (i % 9), (i * 13) % 60),
    'flock-dark-mode': (i) => onDay('2026-10-05', 9 + (i % 8), (i * 17) % 60),
    'flock-login-loop': (i) =>
      i < 4 ? onDay('2026-12-08', 7 + i, 10 + i * 3) : onDay('2026-12-07', 14 + i, 0),
    'flock-vat-number': (i) => onDay('2026-10-14', 9 + (i % 8), (i * 11) % 60),
    'flock-slack-notifications': (i) => onDay('2026-10-15', 9 + (i % 8), (i * 19) % 60),
  };

  interface FlockMemberPlan {
    flockId: string;
    conversationId: string;
    name: string;
    company: string;
    subject: string;
    body: string;
    at: Date;
    answeredAt: Date | null;
  }
  const flockMemberPlans: FlockMemberPlan[] = [];
  let generatedIndex = 0;

  for (const f of FLOCKS) {
    const subjects = lookup(FLOCK_MEMBER_SUBJECTS, f.id, 'flock');
    // K-4: the flock screen's teams chip counts distinct companies across the
    // members. Member i names company (i mod teamCount), so the first
    // teamCount members cover every company exactly once and the count the
    // chip draws matches the prototype.
    const teamCount = f.teamCount;
    for (let i = 0; i < f.memberCount; i++) {
      const quoted = f.quotedMembers[i];
      const name = quoted?.name ?? generatedName(generatedIndex++);
      const company = pickEvery(FLOCK_MEMBER_COMPANIES, i % teamCount);
      const base = quoted ? quoted.body : pickEvery(subjects, i);
      const suffix = Math.floor(i / subjects.length);
      const subject = suffix === 0 ? base : `${base} (${suffix + 1})`;
      const arrival = lookup(FLOCK_MEMBER_DAYS, f.id, 'flock')(i);
      const answered = f.allAnswered ? new Date(arrival.getTime() + 90 * 60 * 1000) : null;
      flockMemberPlans.push({
        flockId: f.id,
        conversationId: `${f.id}-member-${i + 1}`,
        name,
        company,
        subject,
        body: quoted
          ? quoted.body
          : `${subject} It started on ${arrival.toISOString().slice(0, 10)}.`,
        at: arrival,
        answeredAt: answered,
      });
    }
  }

  for (const plan of flockMemberPlans) {
    const customerId = ensureCustomer({
      name: plan.name,
      company: plan.company,
      firstAt: plan.at,
    }).id;
    buildConversation({
      id: plan.conversationId,
      hole: lookup(FLOCK_MEMBER_HOLES, plan.flockId, 'flock'),
      customerId,
      subject: plan.subject,
      body: plan.body,
      at: plan.at,
      status: plan.answeredAt ? 'done' : 'needs_you',
      conf: 93,
      snoozedUntil: null,
      lastMessageAt: plan.answeredAt ?? plan.at,
    });
    addIncoming(plan.conversationId, plan.body, plan.at);
    if (plan.answeredAt) {
      const reply = `Hi ${firstName(plan.name)}, thanks for writing in. The team is on it, and you will hear from us here the moment there is news.`;
      draftRows.push({
        id: `draft-${plan.conversationId}`,
        conversationId: plan.conversationId,
        body: reply,
        status: 'sent',
        sentAt: plan.answeredAt,
        createdAt: plan.answeredAt,
      });
      messageRows.push({
        id: `msg-${plan.conversationId}-out`,
        conversationId: plan.conversationId,
        organizationId: ORGANIZATION_ID,
        direction: 'outgoing',
        channel: 'gmail',
        body: reply,
        sentByType: 'ami',
        createdAt: plan.answeredAt,
      });
      activityRows.push({
        id: `act-${plan.conversationId}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: plan.conversationId,
        action: 'sent',
        actorType: 'ami',
        createdAt: plan.answeredAt,
      });
    }
    flockMemberRows.push({
      id: `fm-${plan.conversationId}`,
      flockId: plan.flockId,
      conversationId: plan.conversationId,
      organizationId: ORGANIZATION_ID,
      createdAt: plan.at,
    });
  }

  // 3. Shooed (W-13): 64 spam and cold pitches that never reached a person.
  const SHOOED_SUBJECTS = [
    'Partner with us for growth',
    'Quick question about your SEO',
    'Boost your productivity by 300 percent',
    'Exclusive lead generation offer',
    'We build apps for startups like yours',
    'Re: your website traffic',
    'Grow your audience fast',
    'A tool every founder needs',
  ];
  for (let i = 0; i < 64; i++) {
    const name = generatedName(100 + i);
    const base = pickEvery(SHOOED_SUBJECTS, i);
    const suffix = Math.floor(i / SHOOED_SUBJECTS.length);
    const subject = suffix === 0 ? base : `${base} (${suffix + 1})`;
    const body = `${subject}. Reply and I will tell you more about what we do.`;
    const arrival = onDay('2026-12-06', 6 + (i % 12), (i * 7) % 60);
    const customerId = ensureCustomer({ name, firstAt: arrival }).id;
    buildConversation({
      id: `cnv-shooed-${i + 1}`,
      hole: 'shooed',
      customerId,
      subject,
      body,
      at: arrival,
      status: 'needs_you',
      conf: 96 + (i % 4),
      snoozedUntil: null,
      lastMessageAt: arrival,
    });
    addIncoming(`cnv-shooed-${i + 1}`, body, arrival);
  }

  // 4. The three How-to fill rows (W-12: How-to 23): simple questions Ami
  // is holding a draft for, from customers not drawn elsewhere.
  const HOW_TO_FILL = [
    {
      name: 'Ines Fontaine',
      subject: 'Renaming our workspace',
      body: 'How do we rename our workspace to match our new company name?',
      at: '2026-12-08T08:50:00Z',
    },
    {
      name: 'Peter Nakanishi',
      subject: 'Changing my password',
      body: 'I lost my password reset email. How do I change my password?',
      at: '2026-12-08T08:12:00Z',
    },
    {
      name: 'Rosa Brinkmann',
      subject: 'Adding a second support address',
      body: 'Can we route a second support address into the same workspace?',
      at: '2026-12-07T17:05:00Z',
    },
  ];
  for (const h of HOW_TO_FILL) {
    const arrival = at(h.at);
    const customerId = ensureCustomer({ name: h.name, firstAt: arrival }).id;
    buildConversation({
      id: `cnv-howto-fill-${h.name.split(' ')[0]?.toLowerCase()}`,
      hole: 'how_to',
      customerId,
      subject: h.subject,
      body: h.body,
      at: arrival,
      status: 'needs_you',
      conf: 92,
      snoozedUntil: null,
      lastMessageAt: arrival,
    });
    addIncoming(`cnv-howto-fill-${h.name.split(' ')[0]?.toLowerCase()}`, h.body, arrival);
  }

  // 4b. The day's approved-and-done work (W-41): the stats' story needs
  // sends Ami wrote and a person approved (14 drafted = 6 waiting + 8 of
  // these) and handoffs Ami passed over that finished (6 handed = 2 open
  // + 4 of these). All done, so the open-queue counts stay as pinned.
  const APPROVED_DONE = [
    {
      name: 'Maren Kolb',
      hole: 'how_to',
      subject: 'Merge two workspaces',
      body: 'We had a trial and a paid workspace. How do we merge them?',
      at: '2026-12-08T06:40:00Z',
    },
    {
      name: 'Tobias Renner',
      hole: 'how_to',
      subject: 'Export our conversations',
      body: 'Can we export all conversations to CSV for our records?',
      at: '2026-12-08T07:05:00Z',
    },
    {
      name: 'Sana Qureshi',
      hole: 'billing',
      subject: 'Update the card on file',
      body: 'Our company card was replaced. Where do I update it?',
      at: '2026-12-08T07:25:00Z',
    },
    {
      name: 'Piet Vos',
      hole: 'billing',
      subject: 'VAT number on the receipt',
      body: 'Our receipt is missing our VAT number. Can you add it?',
      at: '2026-12-08T07:45:00Z',
    },
    {
      name: 'Judith Amsel',
      hole: 'feature_request',
      subject: 'Snooze until a date',
      body: 'Snoozing by hours is nice; can I snooze until a chosen date?',
      at: '2026-12-08T08:05:00Z',
    },
    {
      name: 'Omar Benali',
      hole: 'how_to',
      subject: 'Invite an accountant',
      body: 'Can I invite our accountant without giving her a full seat?',
      at: '2026-12-08T08:30:00Z',
    },
    {
      name: 'Lenny Truitt',
      hole: 'bug',
      subject: 'Search ignores attachments',
      body: 'Searching finds the message text but not anything in attachments.',
      at: '2026-12-08T09:00:00Z',
    },
    {
      name: 'Frida Holm',
      hole: 'feature_request',
      subject: 'Dark mode for the widget',
      body: 'The widget is very bright at night. Any plan for a dark widget?',
      at: '2026-12-08T09:20:00Z',
    },
  ] as const;
  for (const spec of APPROVED_DONE) {
    const arrival = at(spec.at);
    const approvedAt = new Date(arrival.getTime() + 2 * 60 * 1000);
    const customerId = ensureCustomer({ name: spec.name, firstAt: arrival }).id;
    const id = `cnv-approved-${spec.name.split(' ')[0]?.toLowerCase()}`;
    buildConversation({
      id,
      hole: spec.hole as PigeonholeKey,
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status: 'done',
      conf: 91,
      snoozedUntil: null,
      lastMessageAt: approvedAt,
    });
    addIncoming(id, spec.body, arrival);
    draftRows.push({
      id: `draft-${id}`,
      conversationId: id,
      body: `Hi ${spec.name.split(' ')[0]}, here is the answer, checked against your workspace. Reply here if anything is still open.`,
      status: 'sent',
      approvedById: 'usr-wren',
      sentAt: approvedAt,
      createdAt: new Date(arrival.getTime() + 60 * 1000),
    });
    decisionRows.push({
      id: `dec-${id}`,
      draftId: `draft-${id}`,
      autonomy: 'ask_first',
      confidence: 91,
      actedOn: 'approved',
      createdAt: approvedAt,
    });
    messageRows.push({
      id: `msg-${id}-out`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: `Hi ${spec.name.split(' ')[0]}, here is the answer, checked against your workspace. Reply here if anything is still open.`,
      sentByType: 'ami',
      approvedByUserId: 'usr-wren',
      createdAt: approvedAt,
    });
    activityRows.push(
      {
        id: `act-${id}-drafted`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'drafted',
        actorType: 'ami',
        createdAt: new Date(arrival.getTime() + 60 * 1000),
      },
      {
        id: `act-${id}-approved`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'approved',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: approvedAt,
      },
      {
        id: `act-${id}-sent`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'sent',
        actorType: 'ami',
        createdAt: approvedAt,
      },
    );
  }

  // Four handoffs Ami passed over earlier in the day and the team
  // completed (W-41: 6 handed = these 4 + the 2 still open). Each holds
  // the customer exactly once (W-40), like the open ones do.
  const HANDED_DONE = [
    {
      name: 'Bruno Kastner',
      subject: 'Contract clause question',
      body: 'Section 4 of our contract conflicts with your terms. Who decides?',
      at: '2026-12-08T06:10:00Z',
    },
    {
      name: 'Alma Reyes',
      subject: 'Security questionnaire',
      body: 'Our SOC 2 review needs your security questionnaire filled in.',
      at: '2026-12-08T06:35:00Z',
    },
    {
      name: 'Dmitri Volkov',
      subject: 'Legal hold on our account',
      body: 'Please place a legal hold on our account until the dispute ends.',
      at: '2026-12-08T07:15:00Z',
    },
    {
      name: 'Greta Lindqvist',
      subject: 'Data processing addendum',
      body: 'We need a DPA signed before we can send customer data.',
      at: '2026-12-08T07:55:00Z',
    },
  ] as const;
  for (const spec of HANDED_DONE) {
    const arrival = at(spec.at);
    const heldAt = new Date(arrival.getTime() + 2 * 60 * 1000);
    const customerId = ensureCustomer({ name: spec.name, firstAt: arrival }).id;
    const id = `cnv-handed-${spec.name.split(' ')[0]?.toLowerCase()}`;
    buildConversation({
      id,
      hole: 'needs_a_human',
      customerId,
      subject: spec.subject,
      body: spec.body,
      at: arrival,
      status: 'done',
      conf: 41,
      snoozedUntil: null,
      lastMessageAt: heldAt,
      handoffReason: 'legal_and_security',
    });
    addIncoming(id, spec.body, arrival);
    handoffRows.push({
      id: `hand-${id}`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      theRule: 'House rule: anything legal or about contracts goes to a human.',
      theFacts: spec.body,
      worthKnowing: null,
      holdingReplySentAt: heldAt,
      holdingReplyBody: `Hi ${spec.name.split(' ')[0]}, this one goes to a person on our team, and you will hear from them here today.`,
      suggestedUserId: 'usr-wren',
      createdAt: arrival,
    });
    messageRows.push({
      id: `msg-${id}-holding`,
      conversationId: id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: `Hi ${spec.name.split(' ')[0]}, this one goes to a person on our team, and you will hear from them here today.`,
      sentByType: 'ami',
      createdAt: heldAt,
    });
    activityRows.push(
      {
        id: `act-${id}-handed-off`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'handed_off',
        actorType: 'ami',
        createdAt: arrival,
      },
      {
        id: `act-${id}-done`,
        organizationId: ORGANIZATION_ID,
        conversationId: id,
        action: 'done',
        actorType: 'user',
        actorUserId: 'usr-wren',
        createdAt: heldAt,
      },
    );
  }

  // 5. Customer history beyond today (the "Earlier" list, W-16).
  const HISTORY = [
    {
      id: 'cnv-nell-invite-teammate',
      name: 'Nell Abara',
      hole: 'how_to',
      subject: 'How do I invite a teammate?',
      body: 'How do I invite a teammate to our workspace?',
      at: '2026-10-12T11:00:00Z',
      reply:
        'in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click.',
    },
    {
      id: 'cnv-nell-invoice-address',
      name: 'Nell Abara',
      hole: 'billing',
      subject: 'Invoice address for our bookkeeper',
      body: 'Can our bookkeeper get a copy of every invoice?',
      at: '2026-10-03T10:00:00Z',
      reply:
        'yes. Open Settings, then Billing, and add a billing email. They get a copy of every invoice automatically.',
    },
    {
      id: 'cnv-viktor-three-seats',
      name: 'Viktor Elmgren',
      hole: 'billing',
      subject: 'Add three more seats',
      body: 'Three new hires start next week. Can you add three seats to our plan?',
      at: '2026-10-02T09:00:00Z',
      reply:
        'done. Three seats are on your plan, and your next invoice includes them at $29.00 each.',
    },
    {
      id: 'cnv-viktor-kind-words',
      name: 'Viktor Elmgren',
      hole: 'kind_words',
      subject: 'You saved my launch',
      body: 'Your team turned our export problem around in a day. Thank you!',
      at: '2026-08-19T15:00:00Z',
      reply: 'thank you, Viktor. I have shared this with the team.',
    },
    {
      id: 'cnv-viktor-onboarding',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Onboarding for a new team',
      body: 'What is the fastest way to get twelve people set up?',
      at: '2026-06-10T09:30:00Z',
      reply:
        'invite everyone from Settings, then People. They each get an email and join with one click.',
    },
    {
      id: 'cnv-viktor-sso-question',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Do you support single sign-on?',
      body: 'Our IT team asks whether single sign-on is available.',
      at: '2026-05-04T14:00:00Z',
      reply:
        'single sign-on is part of the Airforce plan. I can arrange a call with our team about it.',
    },
    {
      id: 'cnv-viktor-export-help',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Export our time entries',
      body: 'How do we export a year of time entries?',
      at: '2026-04-21T11:45:00Z',
      reply:
        'open Reports, choose the date range, and press Export. One file arrives with every entry in it.',
    },
    {
      id: 'cnv-viktor-first-ticket',
      name: 'Viktor Elmgren',
      hole: 'how_to',
      subject: 'Getting started with Bird Seed',
      body: 'We just signed up. What should we set up first?',
      at: '2026-02-02T10:15:00Z',
      reply:
        'welcome. Connect your support address on the Connectors screen first, then invite the team.',
    },
    {
      id: 'cnv-viktor-invoice-copy',
      name: 'Viktor Elmgren',
      hole: 'billing',
      subject: 'Copy of our March invoice',
      body: 'Can you send a copy of the March invoice?',
      at: '2026-03-20T13:20:00Z',
      reply: 'here it is. I have resent the March invoice to your billing address.',
    },
  ] as const;
  for (const h of HISTORY) {
    const arrival = at(h.at);
    const drawn = CONVERSATIONS.find((c) => c.name === h.name);
    const customerId = ensureCustomer({
      name: h.name,
      company: drawn?.company,
      email: drawn?.email,
      plan: drawn?.plan,
      seats: drawn?.seats,
      since: drawn?.since,
      renews: drawn?.renews,
      firstAt: arrival,
    }).id;
    const answeredAt = new Date(arrival.getTime() + 30 * 60 * 1000);
    buildConversation({
      id: h.id,
      hole: h.hole,
      customerId,
      subject: h.subject,
      body: h.body,
      at: arrival,
      status: 'done',
      conf: 91,
      snoozedUntil: null,
      lastMessageAt: answeredAt,
    });
    addIncoming(h.id, h.body, arrival);
    const reply = `Hi ${firstName(h.name)}, ${h.reply}`;
    draftRows.push({
      id: `draft-${h.id}`,
      conversationId: h.id,
      body: reply,
      status: 'sent',
      sentAt: answeredAt,
      createdAt: answeredAt,
    });
    messageRows.push({
      id: `msg-${h.id}-out`,
      conversationId: h.id,
      organizationId: ORGANIZATION_ID,
      direction: 'outgoing',
      channel: 'gmail',
      body: reply,
      sentByType: 'ami',
      createdAt: answeredAt,
    });
    activityRows.push({
      id: `act-${h.id}-sent`,
      organizationId: ORGANIZATION_ID,
      conversationId: h.id,
      action: 'sent',
      actorType: 'ami',
      createdAt: answeredAt,
    });
  }

  await db.insert(customer).values([...customers.values()]);
  await db.insert(conversation).values(conversationRows);
  await db.insert(message).values(messageRows);
  await db.insert(amiDraft).values(draftRows);
  await db.insert(amiFact).values(factRows);
  await db.insert(amiDecision).values(decisionRows);
  await db.insert(handoff).values(handoffRows);

  // Flocks, issues, return flights (K-1, K-6, K-7).
  await db.insert(flock).values(
    FLOCKS.map((f) => ({
      id: f.id,
      organizationId: ORGANIZATION_ID,
      title: f.title,
      fingerprint: 'fingerprint' in f ? f.fingerprint : null,
      status: f.status,
      landedAt: f.landedAt ? at(f.landedAt) : null,
      createdAt: at(f.since),
    })),
  );
  await db.insert(flockIssue).values(
    FLOCKS.filter((f) => f.issue !== null).map((f) => ({
      id: `issue-${f.id}`,
      flockId: f.id,
      organizationId: ORGANIZATION_ID,
      repo: f.issue!.repo,
      issueNumber: f.issue!.number,
      issueStatus: f.issue!.status,
      linkedById: 'usr-kwame',
    })),
  );
  await db.insert(flockMember).values(flockMemberRows);
  await db.insert(flockReturnFlight).values(
    FLOCKS.filter((f) => f.returnFlight !== null).map((f) => ({
      id: `rf-${f.id}`,
      flockId: f.id,
      organizationId: ORGANIZATION_ID,
      armed: f.returnFlight!.armed,
      notePreview: f.returnFlight!.notePreview,
      outcome: f.status === 'landed' ? 'flock_landed' : null,
      sentById: f.status === 'landed' ? 'usr-wren' : null,
    })),
  );
  // The VAT flock landed through Return flight: one delivered note per person.
  const vatMembers = flockMemberPlans.filter((p) => p.flockId === 'flock-vat-number');
  await db.insert(flockReturnFlightNote).values(
    vatMembers.map((p) => ({
      id: `rfn-${p.conversationId}`,
      returnFlightId: 'rf-flock-vat-number',
      conversationId: p.conversationId,
      organizationId: ORGANIZATION_ID,
      channel: 'gmail',
      delivered: true,
      createdAt: at('2026-10-29T15:00:00Z'),
    })),
  );
  await db.insert(flockHunch).values({
    id: 'hunch-paste-images',
    organizationId: ORGANIZATION_ID,
    fingerprint: HUNCH.fingerprint,
    sampleSize: HUNCH.sampleSize,
    sampleConversationIds: [...HUNCH.conversationIds],
    flockId: null,
    dismissedAt: null,
    createdAt: onDay('2026-12-08', 9, 5),
  });

  // The workspace's own subscription (billing page).
  await db.insert(subscription).values({
    id: 'sub-birdseed',
    organizationId: ORGANIZATION_ID,
    plan: SUBSCRIPTION.plan,
    seatCount: SUBSCRIPTION.seatCount,
    // On the paid plans both limits mean unlimited; metering only gates Fledgling.
    seatLimit: 0,
    conversationLimit: 0,
    conversationsUsed: 0,
    conversationsResetAt: onDay('2026-12-01', 0, 0),
    priceCents: SUBSCRIPTION.priceCents,
    currentPeriodEnd: at(`${SUBSCRIPTION.currentPeriodEnd}T00:00:00Z`),
    createdAt: onDay('2026-03-18', 0, 0),
  });
  await db.insert(paymentCard).values({
    id: 'card-birdseed',
    organizationId: ORGANIZATION_ID,
    stripePaymentMethodId: 'pm_demo_visa_4242',
    brand: SUBSCRIPTION.card.brand,
    last4: SUBSCRIPTION.card.last4,
  });
  await db.insert(invoice).values(
    SUBSCRIPTION.invoices.map((inv): typeof invoice.$inferInsert => ({
      id: `inv-${inv.date}`,
      organizationId: ORGANIZATION_ID,
      stripeInvoiceId: `in_demo_${inv.date.replace(/-/g, '')}`,
      amountCents: SUBSCRIPTION.priceCents,
      status: 'paid',
      plan: SUBSCRIPTION.plan,
      seatCount: SUBSCRIPTION.seatCount,
      cardBrand: SUBSCRIPTION.card.brand,
      cardLast4: SUBSCRIPTION.card.last4,
      billedToUserId: 'usr-wren',
      periodStart: new Date(at(`${inv.date}T00:00:00Z`).getTime() - 30 * 24 * 60 * 60 * 1000),
      paidAt: at(`${inv.date}T09:00:00Z`),
      createdAt: at(`${inv.date}T09:00:00Z`),
    })),
  );

  // Activity details the Ami page draws (W-41), over the generic lines above.
  const DETAIL_OVERRIDES: Record<string, string> = {
    'act-cnv-nell-duplicate-charge-drafted': 'Found a duplicate $58.00 charge in Stripe.',
    'act-cnv-oskar-invite-teammate-sent': 'Used the Notion page on seats and invites.',
    'act-cnv-viktor-renewal-terms-handed-off': 'House rule: legal topics go to a human.',
    'act-cnv-naomi-exports-sent': 'Linked the Downloads page and the flock update.',
  };
  for (const row of activityRows) {
    const detail = DETAIL_OVERRIDES[row.id as string];
    if (detail) {
      row.detail = detail;
    }
  }
  // The 10:21 line on Ami's page: a fresh export complaint matched to #212.
  activityRows.push({
    id: 'act-flock-safari-export-member-4-matched',
    organizationId: ORGANIZATION_ID,
    conversationId: 'flock-safari-export-member-4',
    action: 'flock_matched',
    detail: 'Same Safari export failure as 40 earlier messages.',
    actorType: 'ami',
    createdAt: onDay('2026-12-08', 10, 21),
  });

  await db.insert(activityLog).values(activityRows);

  // The team's notes to the makers (W-81), exactly the prototype's three.
  await db.insert(feedbackNote).values(
    FEEDBACK_NOTES.map((note, i) => ({
      id: `fb-note-${i + 1}`,
      organizationId: ORGANIZATION_ID,
      authorId: `usr-${note.key}`,
      body: note.body,
      status: note.status,
      createdAt: at(note.at),
    })),
  );

  return {
    organization: 'Bird Seed',
    users: TEAM.length,
    pigeonholes: PIGEONHOLES.length,
    customers: customers.size,
    conversations: conversationRows.length,
    messages: messageRows.length,
    drafts: draftRows.length,
    flocks: FLOCKS.length,
    flockMembers: flockMemberRows.length,
    connectors: CONNECTORS.length,
    activityEntries: activityRows.length,
    feedbackNotes: FEEDBACK_NOTES.length,
  };
}

/** A reset in one call: wipe everything, seed again. Under 20 seconds. */
export async function resetWorkspace(db: AnyDb): Promise<SeedSummary> {
  await truncateAll(db);
  return seedWorkspace(db);
}
