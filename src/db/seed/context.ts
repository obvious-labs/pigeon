/**
 * The Bird Seed builder's shared context (Q-6): the customer roster, the
 * row accumulators and the ensure/build/add closures every domain section
 * fills. A fresh instance per seed run keeps the builder's original
 * per-run scoping. Split out of seedWorkspace.ts per the audit's
 * oversized-modules table; the factory body is the builder's original
 * context block, verbatim.
 */
import type {
  activityLog,
  amiDecision,
  amiDraft,
  amiFact,
  conversation,
  handoff,
  message,
} from '@/db/schema/inbox';
import type { flockMember } from '@/db/schema/flocks';
import type { PigeonholeKey } from './data';
import { at, customerEmail, ORGANIZATION_ID } from './helpers';

/** One customer row being built, as the builder's roster holds it. */
interface SeedCustomerRow {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  company: string | null;
  plan: string | null;
  seats: number | null;
  lastRating: string | null;
  connectedAccounts: { label: string; value: string }[];
  customerSince: Date | null;
  renewsOn: Date | null;
  createdAt: Date;
}

export interface SeedContext {
  customers: Map<string, SeedCustomerRow>;
  conversationRows: (typeof conversation.$inferInsert)[];
  messageRows: (typeof message.$inferInsert)[];
  draftRows: (typeof amiDraft.$inferInsert)[];
  factRows: (typeof amiFact.$inferInsert)[];
  decisionRows: (typeof amiDecision.$inferInsert)[];
  handoffRows: (typeof handoff.$inferInsert)[];
  activityRows: (typeof activityLog.$inferInsert)[];
  flockMemberRows: (typeof flockMember.$inferInsert)[];
  /** Section 2's plans; the Return-flight write-out reads the VAT members. */
  flockMemberPlans: {
    flockId: string;
    conversationId: string;
    name: string;
    company: string;
    subject: string;
    body: string;
    at: Date;
    answeredAt: Date | null;
  }[];
  ensureCustomer: (spec: {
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
  }) => SeedCustomerRow;
  buildConversation: (input: {
    id: string;
    hole: PigeonholeKey;
    customerId: string;
    subject: string;
    body: string;
    at: Date;
    status: 'needs_you' | 'waiting_on_customer' | 'done';
    conf: number | null;
    /** The second hole Ami considered; null when there was none. */
    sortAlternative?: PigeonholeKey | null;
    snoozedUntil: Date | null;
    lastMessageAt: Date;
    handoffReason?: 'contract_question' | 'upset_twice' | 'legal_and_security' | null;
  }) => void;
  addIncoming: (id: string, body: string, atDate: Date, externalThreadId?: string) => void;
}

/**
 * A fresh context for one seed run: empty accumulators and an empty
 * roster, exactly as the builder scoped them per run before the split.
 */
export function createSeedContext(): SeedContext {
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
    /** The second hole Ami considered; null when there was none. */
    sortAlternative?: PigeonholeKey | null;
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
      sortAlternativeId: input.sortAlternative ? `ph-${input.sortAlternative}` : null,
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

  const flockMemberPlans: SeedContext['flockMemberPlans'] = [];

  return {
    customers,
    conversationRows,
    messageRows,
    draftRows,
    factRows,
    decisionRows,
    handoffRows,
    activityRows,
    flockMemberRows,
    flockMemberPlans,
    ensureCustomer,
    buildConversation,
    addIncoming,
  };
}
