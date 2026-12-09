/**
 * The Billing page's drawn states (T9): the prototype's thirteen states
 * derived purely from the subscription row, the card, the invoices and the
 * roster. Every word is the prototype's (design/prototypes/billing.html,
 * drawn for dec7) — this module owns them so tests can assert them and the
 * page component only renders what is here. No dates or amounts are
 * invented: each is computed from the row the way the domain charges it.
 */
import type { InvoiceRow, SubscriptionRow } from '@/data-access/billing';
import { snapshotOf } from '@/core/billing/service';
import type { SubscriptionSnapshot } from '@/core/billing/state-machine';
import { formatUsd } from '@/core/shared/money';
import { flockTotalCents, PLANS, AIRFORCE_EMAIL } from '@/core/billing/plans';
import { conversationMeter, type ConversationMeter } from '@/core/billing/conversations';

/** "November 18" — the day as every billing screen shows it (UTC). */
function formatDay(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** The stored brand ("visa", from the seed; "Visa", from the double) drawn the prototype's way. */
function cardBrandWords(brand: string): string {
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

/** "Visa ending 4242". */
function cardWords(card: { brand: string; last4: string }): string {
  return `${cardBrandWords(card.brand)} ending ${card.last4}`;
}

type BillingTone = 'neutral' | 'green' | 'violet';

interface BillingChip {
  words: string;
  tone: BillingTone;
}

interface BillingStat {
  value: string;
  label: string;
}

interface BillingFact {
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

interface BillingBanner {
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

interface Derived {
  row: SubscriptionRow;
  snap: SubscriptionSnapshot;
  now: Date;
  total: string;
  seatStat: BillingStat;
  card: { brand: string; last4: string } | null;
}

/** Flock's next payment day: the period already paid for, else 30 days out — the cycle the adapter charges on. */
function nextPaymentDate(row: SubscriptionRow, now: Date): Date {
  if (row.currentPeriodEnd) return row.currentPeriodEnd;
  const in30 = new Date(now);
  in30.setUTCDate(in30.getUTCDate() + 30);
  return in30;
}

function trialDaysLeftOf(snap: SubscriptionSnapshot, now: Date): number | null {
  if (snap.plan !== 'flock_trial' || snap.trialEndsAt === null) return null;
  const msLeft = snap.trialEndsAt.getTime() - now.getTime();
  return Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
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

function invoiceView(row: InvoiceRow, input: BillingViewInput): BillingInvoiceView {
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
function sideCards(current: string): BillingSideCards {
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

function flockPaidCard(d: Derived): BillingPlanCard {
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

function flockPastDueCard(d: Derived, openInvoice: InvoiceRow): BillingPlanCard {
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

function flockCancelledCard(d: Derived, cancelAt: Date): BillingPlanCard {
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

function flockTrialCard(d: Derived, daysLeft: number | null, endDay: string): BillingPlanCard {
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

function fledglingCard(d: Derived, memberCount: number): BillingPlanCard {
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

/** The seat-growth banner (W-72): a seat count above the newest invoice's means someone joined. */
function seatAddedBanner(input: BillingViewInput, now: Date): BillingBanner | null {
  const { subscription, invoices, members } = input;
  // listInvoices returns oldest first; the newest is last.
  const newestInvoice = invoices.at(-1);
  if (!newestInvoice || subscription.seatCount <= newestInvoice.seatCount) return null;
  const joiner = [...members].sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())[0];
  if (!joiner) return null;
  return {
    role: 'status',
    title: `${joiner.name} joined`,
    line: `${input.workspaceName} has ${subscription.seatCount} seats now. The next payment, on ${formatDay(nextPaymentDate(subscription, now))}, is ${formatUsd(flockTotalCents(subscription.seatCount))}. There is no charge for the rest of this month.`,
    action: null,
  };
}

/** The Fledgling limit banners (W-66): near the cap a count-down, past it Ami's pause. */
function limitBanner(meter: ConversationMeter): BillingBanner | null {
  if (meter.state === 'notice') {
    return {
      role: 'status',
      title: `${meter.notice.left} conversations left this month.`,
      line: `The count starts again on ${meter.notice.resetsOn}. Flock has no limit, and the first 14 days are free.`,
      action: { kind: 'start_trial', words: 'Try Flock free for 14 days', tone: 'primary' },
    };
  }
  if (meter.state === 'over_limit') {
    return {
      role: 'status',
      title: "This month's 100 conversations are used.",
      line: meter.notice.text,
      action: { kind: 'start_trial', words: 'Try Flock free for 14 days', tone: 'primary' },
    };
  }
  return null;
}

/** The "Flock ended" banner (W-75): Fledgling with the card kept for restart. */
function flockEndedBanner(input: BillingViewInput, now: Date): BillingBanner | null {
  if (!input.card) return null;
  // The keepers of a working seat (W-71): the owner and the person who joined first.
  const sorted = [...input.members].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  const owner = sorted.find((member) => member.role === 'owner');
  const firstJoiner = sorted.find((member) => member.userId !== owner?.userId);
  const keepers =
    owner && firstJoiner && input.members.length > PLANS.fledgling.seatLimit
      ? `only ${owner.name} and ${firstJoiner.name} can reply or change settings until Flock is back.`
      : 'everyone keeps their seat.';
  return {
    role: 'status',
    title: `Flock ended on ${formatDay(input.subscription.currentPeriodEnd ?? now)}.`,
    line: `${input.workspaceName} is on Fledgling now, and nothing was deleted. Fledgling has 2 seats and your team has ${input.members.length} people, so everyone can read, but ${keepers}`,
    action: { kind: 'restart', words: 'Start Flock again', tone: 'primary' },
  };
}

/** The one-shot banners a checkout return draws (W-70, W-74, W-80). */
function eventBannerFor(input: BillingViewInput, nextDay: string): BillingBanner | null {
  if (!input.event || !input.card) return null;
  const total = formatUsd(flockTotalCents(Math.max(1, input.subscription.seatCount)));
  if (input.event === 'card_added') {
    return {
      role: 'status',
      title: 'Card added',
      line: `${cardWords(input.card)} is on file. The first payment is ${total} on ${nextDay}.`,
      action: null,
    };
  }
  if (input.event === 'card_changed') {
    return {
      role: 'status',
      title: 'Card changed',
      line: `${cardWords(input.card)} is on file. The next payment, ${total} on ${nextDay}, goes on it.`,
      action: null,
    };
  }
  // payment_fixed (W-74): the retried invoice's row carries the day it settled
  // (the newest settled one, since listInvoices returns oldest first).
  const settled = input.invoices
    .filter((invoice) => invoice.status === 'paid' && invoice.paidAt)
    .at(-1);
  return {
    role: 'status',
    title: 'Payment went through',
    line: `${cardWords(input.card)} paid the ${settled ? formatUsd(settled.amountCents) : ''} due from ${settled ? formatDay(settled.periodStart) : ''}. Flock carries on, and the next payment is on ${nextDay}.`,
    action: null,
  };
}

export function billingView(input: BillingViewInput): BillingView {
  const now = input.now ?? new Date();
  const row = input.subscription;
  const snap = snapshotOf(row);
  const derived: Derived = {
    row,
    snap,
    now,
    total: formatUsd(flockTotalCents(Math.max(1, row.seatCount))),
    seatStat: { value: String(row.seatCount), label: 'seats in use' },
    card: input.card,
  };
  const side = sideCards(row.plan);
  const owner = input.viewerRole === 'owner';

  // A non-owner reads the plan; the actions, the invoices and the card stay
  // with the workspace's billing manager (W-76). The card is the workspace's
  // real plan state, with the actions and facts that touch money stripped.
  if (!owner) {
    const card = planCardFor(derived, input);
    const firstName = input.manager.name.split(' ')[0];
    const managedBy: BillingFact = {
      term: 'Managed by',
      description: `${input.manager.name}. Ask ${firstName} to change the plan or the card.`,
    };
    return {
      kind: 'managed',
      planCard: { ...card, actions: [], facts: [managedBy] },
      side,
      managedBy,
    };
  }

  if (row.plan === 'flock') {
    const openInvoice = input.invoices.find((invoice) => invoice.status !== 'paid');
    const nextDay = formatDay(nextPaymentDate(row, now));

    // Past due (W-74): a retry window is open and an invoice did not go through.
    if (row.paymentRetryUntil && openInvoice) {
      return {
        kind: 'owner',
        banner: {
          role: 'status',
          title: "Your last payment didn't go through.",
          line: `The card ending ${input.card?.last4 ?? '····'} was declined on ${formatDay(openInvoice.periodStart)}. Pigeon keeps working and tries again until ${formatDay(row.paymentRetryUntil)}. After that, ${input.workspaceName} moves to Fledgling.`,
          action: null,
        },
        planCard: flockPastDueCard(derived, openInvoice),
        invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
        side,
      };
    }

    // Cancelled, not yet over (W-75): Flock runs to the day already paid for.
    if (snap.cancelAt && snap.cancelAt > now) {
      return {
        kind: 'owner',
        banner: {
          role: 'status',
          title: `Flock ends on ${formatDay(snap.cancelAt)}.`,
          line: `After that, ${input.workspaceName} moves to Fledgling: 100 conversations a month and 2 seats. Nothing is deleted.`,
          action: { kind: 'resume', words: 'Keep Flock', tone: 'primary' },
        },
        planCard: flockCancelledCard(derived, snap.cancelAt),
        invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
        side,
      };
    }

    // Paid and riding (W-64): the plan card, the invoices, the seats.
    return {
      kind: 'owner',
      banner: eventBannerFor(input, nextDay) ?? seatAddedBanner(input, now),
      planCard: flockPaidCard(derived),
      invoices: { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() },
      side,
    };
  }

  if (row.plan === 'flock_trial') {
    const daysLeft = trialDaysLeftOf(snap, now);
    const endDay = row.trialEndsAt ? formatDay(row.trialEndsAt) : '';
    return {
      kind: 'owner',
      banner: null,
      planCard: flockTrialCard(derived, daysLeft, endDay),
      invoices: {
        empty: `No invoices yet. The first comes on ${endDay}, if you add a card.`,
      },
      side,
    };
  }

  // Fledgling (W-65, W-66, W-71, W-75): the free plan, the meter, and —
  // when a kept card is on file — the "Flock ended" banner and restart.
  const meter = conversationMeter({
    plan: 'fledgling',
    conversationsUsed: row.conversationsUsed,
    now,
  });
  return {
    kind: 'owner',
    banner: limitBanner(meter) ?? flockEndedBanner(input, now),
    planCard: fledglingCard(derived, input.members.length),
    invoices: input.invoices.length
      ? { rows: input.invoices.map((invoice) => invoiceView(invoice, input)).reverse() }
      : { empty: 'No invoices. Fledgling is free.' },
    side,
  };
}

/** The plan card for the row's actual plan state, shared by both view kinds. */
function planCardFor(d: Derived, input: BillingViewInput): BillingPlanCard {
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

/** The billing mutations a provider failure can come from (W-70, W-75). */
export type BillingFailureKind = 'checkout_failed' | 'cancel_failed' | 'resume_failed';

/** "November 18" — the day format the page's dialogs and banners share. */
export function formatBillingDay(date: Date): string {
  return formatDay(date);
}

/**
 * The plain-language banner a provider failure draws (W-70, W-74, W-80):
 * what happened in Pigeon's words, what is and is not true, and the next
 * step — never a silent 500.
 */
export function billingFailureBanner(kind: BillingFailureKind): { title: string; line: string } {
  switch (kind) {
    case 'checkout_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Nothing was charged and your plan is unchanged. Try again in a moment; if it keeps failing, write to us and we will sort it.',
      };
    case 'cancel_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Your cancellation did not go through, and nothing was changed. Flock carries on as it was. Try again in a moment.',
      };
    case 'resume_failed':
      return {
        title: 'We could not reach the payment provider',
        line: 'Flock is still set to cancel at the day already paid for — nothing was changed. Try again in a moment.',
      };
  }
}
