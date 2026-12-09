/**
 * The Billing page's drawn copy (T9): the view types, the invoice rows,
 * the plan cards and the side cards — every word is the prototype's
 * (design/prototypes/billing.html, drawn for dec7). Split out of
 * billing-view.ts per the audit's oversized-modules table; the exports
 * keep their signatures.
 */
import type { InvoiceRow, SubscriptionRow } from '@/data-access/billing';
import type { SubscriptionSnapshot } from '@/core/billing/state-machine';
import { formatUsd } from '@/core/shared/money';
import { PLANS, AIRFORCE_EMAIL } from '@/core/billing/plans';
import { conversationMeter } from '@/core/billing/conversations';
import { cardBrandWords, cardWords, formatDay, nextPaymentDate, trialDaysLeftOf } from './format';

/** The billing mutations a provider failure can come from (W-70, W-75). */
export type BillingFailureKind = 'checkout_failed' | 'cancel_failed' | 'resume_failed';

type BillingTone = 'neutral' | 'green' | 'violet';

interface BillingChip {
  words: string;
  tone: BillingTone;
}

interface BillingStat {
  value: string;
  label: string;
}

export interface BillingFact {
  term: string;
  description: string;
}

/** What a billing button does; the page maps the kind onto one server action. */
type BillingActionKind =
  'start_trial' | 'add_card' | 'change_card' | 'update_card' | 'cancel' | 'resume' | 'restart';

export interface BillingAction {
  kind: BillingActionKind;
  words: string;
  tone: 'primary' | 'secondary' | 'quiet';
}

export interface BillingBanner {
  role: 'status';
  title: string;
  line: string | null;
  action: BillingAction | null;
}

/** The conversations meter under a Fledgling plan card. */
interface BillingUsage {
  head: string;
  count: string;
  meterNow: number;
  meterMax: number;
  meta: string;
}

/** One invoice row, plus the receipt dialog's fields. */
export interface BillingInvoiceView {
  id: string;
  date: string;
  what: string;
  amount: string;
  chip: BillingChip;
  receipt: {
    title: string;
    line: string;
    facts: BillingFact[];
    statusChip: BillingChip;
  };
}

interface BillingPlanCard {
  planName: string;
  chip: BillingChip;
  blurb: string;
  stats: BillingStat[];
  facts: BillingFact[];
  actions: BillingAction[];
  usage: BillingUsage | null;
}

interface BillingSideCards {
  seatsHeading: string;
  seatsWords: string;
  plansRows: {
    name: string;
    price: string;
    priceIsLink: boolean;
    desc: string;
    isCurrent: boolean;
  }[];
}

export type BillingView =
  | {
      kind: 'owner';
      banner: BillingBanner | null;
      planCard: BillingPlanCard;
      invoices: { empty: string } | { rows: BillingInvoiceView[] } | null;
      side: BillingSideCards;
    }
  | {
      kind: 'managed';
      planCard: BillingPlanCard;
      side: BillingSideCards;
      managedBy: BillingFact;
    };

export interface BillingViewInput {
  subscription: SubscriptionRow;
  card: { brand: string; last4: string } | null;
  invoices: InvoiceRow[];
  viewerRole: string;
  /** Newest last, as the roster query returns them. The email feeds the receipt's copy line. */
  members: { userId: string; name: string; email: string; role: string; joinedAt: Date }[];
  workspaceName: string;
  /** The workspace's billing manager: the owner member's user. */
  manager: { name: string; email: string };
  /** The banner a checkout return draws, one-shot. */
  event?: 'card_added' | 'card_changed' | 'payment_fixed' | null;
  now?: Date;
}

export interface Derived {
  row: SubscriptionRow;
  snap: SubscriptionSnapshot;
  now: Date;
  total: string;
  seatStat: BillingStat;
  card: { brand: string; last4: string } | null;
}

/** "Flock, 5 seats" — what each invoice was for. */
function invoiceWhat(row: InvoiceRow): string {
  return `Flock, ${row.seatCount} seats`;
}

function invoiceChip(row: InvoiceRow): BillingChip {
  if (row.status !== 'paid' || !row.paidAt) return { words: "Didn't go through", tone: 'neutral' };
  // The late payment draws its day: "Paid November 21" (the payment-fixed state).
  const paidDay = formatDay(row.paidAt);
  const periodDay = formatDay(row.periodStart);
  return paidDay === periodDay
    ? { words: 'Paid', tone: 'green' }
    : { words: `Paid ${paidDay}`, tone: 'green' };
}

/** The receipt's "a copy went to" address: the person billed, by their user id, else the manager's. */
function billedToEmailOf(row: InvoiceRow, input: BillingViewInput): string {
  const billed = input.members.find((member) => member.userId === row.billedToUserId);
  return billed?.email ?? input.manager.email;
}

export function invoiceView(row: InvoiceRow, input: BillingViewInput): BillingInvoiceView {
  return {
    id: row.id,
    date: formatDay(row.periodStart),
    what: invoiceWhat(row),
    amount: formatUsd(row.amountCents),
    chip: invoiceChip(row),
    receipt: {
      title: `Receipt for ${formatDay(row.periodStart)}`,
      line: `${input.workspaceName} paid Pigeon ${formatUsd(row.amountCents)}. A copy went to ${billedToEmailOf(row, input)}.`,
      facts: [
        {
          term: 'Plan',
          // The per-seat price the invoice itself carries — never a re-derived constant.
          description: `Flock, ${row.seatCount} seats at ${formatUsd(
            Math.round(row.amountCents / Math.max(1, row.seatCount)),
          )}`,
        },
        { term: 'Amount', description: formatUsd(row.amountCents) },
        { term: 'Status', description: row.status === 'paid' ? 'Paid' : "Didn't go through" },
        {
          term: 'Paid with',
          description:
            row.cardBrand && row.cardLast4
              ? `${cardBrandWords(row.cardBrand)} ending ${row.cardLast4}`
              : input.card
                ? cardWords(input.card)
                : 'No card on file',
        },
        { term: 'Date', description: formatDay(row.periodStart) },
        { term: 'Billed to', description: input.workspaceName },
      ],
      statusChip: invoiceChip(row),
    },
  };
}

/** The plans card as the prototype draws it, with the current plan marked. */
export function sideCards(current: string): BillingSideCards {
  return {
    seatsHeading: 'Seats',
    seatsWords:
      'Everyone on the team is a seat. On Flock each seat is $29.00 a month, and a new seat starts when the person you invite joins.',
    plansRows: [
      {
        name: 'Fledgling',
        price: '$0',
        priceIsLink: false,
        desc: 'For teams finding their wings. 100 conversations a month, 2 seats.',
        isCurrent: current === 'fledgling',
      },
      {
        name: 'Flock',
        price: '$29 per seat, monthly',
        priceIsLink: false,
        desc: 'Everything a growing support team needs. Unlimited conversations.',
        isCurrent: current === 'flock' || current === 'flock_trial',
      },
      {
        name: 'Airforce',
        price: "Let's talk",
        priceIsLink: true,
        desc: 'For companies with rules about birds. Single sign-on, data residency, a named human.',
        isCurrent: current === 'airforce',
      },
    ],
  };
}

const AIRFORCE_MAILTO = `mailto:${AIRFORCE_EMAIL}?subject=Airforce`;

export { AIRFORCE_MAILTO };

/** The usage block a Fledgling plan card draws, from the domain's meter. */
function fledglingUsage(row: SubscriptionRow, now: Date): BillingUsage {
  const meter = conversationMeter({
    plan: 'fledgling',
    conversationsUsed: row.conversationsUsed,
    now,
  });
  const resetsOn = meter.notice?.resetsOn ?? null;
  return {
    head: 'Conversations this month',
    count: `${row.conversationsUsed} of ${meter.limit ?? 100}`,
    meterNow: row.conversationsUsed,
    meterMax: meter.limit ?? 100,
    meta: resetsOn
      ? `The count starts again on ${resetsOn}. Every message still arrives after 100; Ami waits until then to sort and draft.`
      : 'Every message still arrives after 100; Ami waits until then to sort and draft.',
  };
}

// The per-plan card builders: one per drawn plan state, shared by the
// owner's view and the managed view a teammate reads.

export function flockPaidCard(d: Derived): BillingPlanCard {
  return {
    planName: 'Flock',
    chip: { words: 'Paid monthly', tone: 'green' },
    blurb: '$29 per seat, monthly. Everything a growing support team needs.',
    stats: [d.seatStat, { value: d.total, label: 'a month' }],
    facts: [
      {
        term: 'Next payment',
        description: `${d.total} on ${formatDay(nextPaymentDate(d.row, d.now))}`,
      },
      { term: 'Card', description: d.card ? cardWords(d.card) : 'No card on file' },
    ],
    actions: [
      { kind: 'change_card', words: 'Change card', tone: 'secondary' },
      { kind: 'cancel', words: 'Cancel Flock', tone: 'quiet' },
    ],
    usage: null,
  };
}

export function flockPastDueCard(d: Derived, openInvoice: InvoiceRow): BillingPlanCard {
  const nextTry = new Date(openInvoice.periodStart);
  nextTry.setUTCDate(nextTry.getUTCDate() + 3);
  return {
    planName: 'Flock',
    chip: { words: 'Payment due', tone: 'neutral' },
    blurb: '$29 per seat, monthly. Everything a growing support team needs.',
    stats: [d.seatStat, { value: formatUsd(openInvoice.amountCents), label: 'due now' }],
    facts: [
      { term: 'Next try', description: formatDay(nextTry) },
      { term: 'Card', description: d.card ? `${cardWords(d.card)}, declined` : 'No card on file' },
    ],
    actions: [{ kind: 'update_card', words: 'Update card', tone: 'primary' }],
    usage: null,
  };
}

export function flockCancelledCard(d: Derived, cancelAt: Date): BillingPlanCard {
  return {
    planName: 'Flock',
    chip: { words: `Ends ${formatDay(cancelAt)}`, tone: 'neutral' },
    blurb: `$29 per seat, monthly. Paid until ${formatDay(cancelAt)}.`,
    stats: [d.seatStat, { value: '$0.00', label: 'next payment' }],
    facts: [
      { term: 'Next payment', description: 'None' },
      { term: 'Card', description: d.card ? cardWords(d.card) : 'No card on file' },
    ],
    actions: [],
    usage: null,
  };
}

export function flockTrialCard(
  d: Derived,
  daysLeft: number | null,
  endDay: string,
): BillingPlanCard {
  return {
    planName: 'Flock',
    chip: { words: 'Trial', tone: 'violet' },
    blurb: `${daysLeft} days left. The trial ends on ${endDay}. Add a card to keep Flock after that; nothing is charged before then.`,
    stats: [d.seatStat, { value: d.total, label: 'a month after the trial' }],
    facts: [
      { term: 'First payment', description: `${d.total} on ${endDay}, once a card is added` },
      { term: 'Card', description: d.card ? cardWords(d.card) : 'None yet' },
    ],
    actions: d.card
      ? [{ kind: 'change_card', words: 'Change card', tone: 'secondary' }]
      : [{ kind: 'add_card', words: 'Add a card', tone: 'primary' }],
    usage: null,
  };
}

export function fledglingCard(d: Derived, memberCount: number): BillingPlanCard {
  return {
    planName: 'Fledgling',
    chip: { words: 'Free', tone: 'neutral' },
    blurb: 'For teams finding their wings. 100 conversations a month and 2 seats.',
    stats: d.card
      ? [
          {
            value: `${memberCount} people`,
            label: `on ${PLANS.fledgling.seatLimit} seats`,
          },
        ]
      : [
          {
            value: `${memberCount} of ${PLANS.fledgling.seatLimit}`,
            label: 'seats in use',
          },
        ],
    facts: [
      {
        term: 'Card',
        description: d.card
          ? `${cardWords(d.card)}, kept for when Flock starts again`
          : 'None needed',
      },
    ],
    actions: d.card ? [{ kind: 'restart', words: 'Start Flock again', tone: 'primary' }] : [],
    usage: fledglingUsage(d.row, d.now),
  };
}

/** The plan card for the row's actual plan state, shared by both view kinds. */
export function planCardFor(d: Derived, input: BillingViewInput): BillingPlanCard {
  const row = d.row;
  if (row.plan === 'flock') {
    const openInvoice = input.invoices.find((invoice) => invoice.status !== 'paid');
    if (row.paymentRetryUntil && openInvoice) return flockPastDueCard(d, openInvoice);
    if (d.snap.cancelAt && d.snap.cancelAt > d.now) return flockCancelledCard(d, d.snap.cancelAt);
    return flockPaidCard(d);
  }
  if (row.plan === 'flock_trial') {
    const endDay = row.trialEndsAt ? formatDay(row.trialEndsAt) : '';
    return flockTrialCard(d, trialDaysLeftOf(d.snap, d.now), endDay);
  }
  return fledglingCard(d, input.members.length);
}
