import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';

import { requireAuthSession } from '@/auth/session';
import { requireWorkspaceContext } from '@/auth/workspace';
import { getOrCreateSubscription, getCard, listInvoices } from '@/core/billing/data';
import { listMembersWithUsers } from '@/core/team/data';
import { getOrganization } from '@/core/workspace';

import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { Stat } from '@design/components/Stat';
import { Table, type TableColumn } from '@design/components/Table';

import {
  billingView,
  billingFailureBanner,
  formatBillingDay,
  AIRFORCE_MAILTO,
  type BillingView,
  type BillingFailureKind,
} from '@/core/billing/billing-view';
import type { BillingInvoiceView } from '@/core/billing/copy';
import { BillingActions, ReceiptDialog } from './billing-dialogs';
import {
  startTrialAction,
  startCheckoutAction,
  cancelFlockAction,
  resumeFlockAction,
} from './actions';
import './billing.css';

export const metadata: Metadata = { title: 'Billing' };

/**
 * The Billing page (T9): every prototype state (design/prototypes/
 * billing.html, drawn for dec7) derived from the subscription row by
 * `billingView` and rendered from the design system. Nothing here decides
 * words or amounts; a refused domain transition simply draws the true
 * state on the next render. The render is read-only: the checkout
 * return's reconciliation lives in /api/billing/checkout-return (W-70) —
 * a render that wrote would run side effects in a GET.
 */

const EVENTS = ['card_added', 'card_changed', 'payment_fixed'] as const;
type BillingEvent = (typeof EVENTS)[number];

function eventOf(raw: string | string[] | undefined): BillingEvent | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return EVENTS.includes(value as BillingEvent) ? (value as BillingEvent) : null;
}

const FAILURES: BillingFailureKind[] = ['checkout_failed', 'cancel_failed', 'resume_failed'];

function failureOf(raw: string | string[] | undefined): BillingFailureKind | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return FAILURES.includes(value as BillingFailureKind) ? (value as BillingFailureKind) : null;
}

function Banner({
  view,
  workspaceName,
  runsUntil,
}: {
  view: Extract<BillingView, { kind: 'owner' }>;
  workspaceName: string;
  runsUntil: string | null;
}) {
  const banner = view.banner;
  if (!banner) return null;
  return (
    <section className="pg-banner bl-banner" role="status">
      <div>
        <b>{banner.title}</b>
        {banner.line ? <span className="pg-banner-line">{banner.line}</span> : null}
      </div>
      {banner.action ? (
        <Actions actions={[banner.action]} workspaceName={workspaceName} runsUntil={runsUntil} />
      ) : null}
    </section>
  );
}

function Actions({
  actions,
  workspaceName,
  runsUntil,
}: {
  actions: Parameters<typeof BillingActions>[0]['actions'];
  workspaceName: string;
  runsUntil: string | null;
}) {
  return (
    <BillingActions
      actions={actions}
      startTrial={startTrialAction}
      startCheckout={startCheckoutAction}
      cancelFlock={cancelFlockAction}
      resumeFlock={resumeFlockAction}
      workspaceName={workspaceName}
      runsUntil={runsUntil}
    />
  );
}

function FailureBanner({ failure }: { failure: BillingFailureKind }) {
  const banner = billingFailureBanner(failure);
  return (
    <section className="pg-banner bl-banner" role="alert">
      <div>
        <b>{banner.title}</b>
        <span className="pg-banner-line">{banner.line}</span>
      </div>
    </section>
  );
}

function PlanCard({
  card,
  workspaceName,
  runsUntil,
}: {
  card: BillingView['planCard'];
  workspaceName: string;
  runsUntil: string | null;
}) {
  return (
    <Card>
      <div className="bl-plan">
        <div className="bl-plan-head">
          <h2 className="bl-plan-name">{card.planName}</h2>
          <Chip tone={card.chip.tone}>{card.chip.words}</Chip>
        </div>
        <p className="bl-blurb">{card.blurb}</p>
        <div className="pg-stats bl-stats">
          {card.stats.map((stat) => (
            <Stat key={stat.label} value={stat.value} label={stat.label} />
          ))}
        </div>
        <dl className="bl-facts">
          {card.facts.map((fact) => (
            <div key={fact.term}>
              <dt>{fact.term}</dt>
              <dd>{fact.description}</dd>
            </div>
          ))}
        </dl>
        {card.actions.length ? (
          <Actions actions={card.actions} workspaceName={workspaceName} runsUntil={runsUntil} />
        ) : null}
        {card.usage ? (
          <div className="bl-usage">
            <div className="bl-usage-head">
              <b>{card.usage.head}</b>
              <span>{card.usage.count}</span>
            </div>
            <div
              className="pg-meter"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={card.usage.meterMax}
              aria-valuenow={card.usage.meterNow}
              aria-label={card.usage.head}
            >
              <i
                style={{
                  width: `${Math.min(100, (card.usage.meterNow / card.usage.meterMax) * 100)}%`,
                }}
              />
            </div>
            <p className="pg-t-meta">{card.usage.meta}</p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function Invoices({ view }: { view: Extract<BillingView, { kind: 'owner' }> }) {
  if (!view.invoices) return null;
  if ('empty' in view.invoices) {
    return (
      <Card style={{ padding: 0 }}>
        <div className="bl-invoices">
          <h2 className="bl-head">Invoices</h2>
          <p className="bl-empty">{view.invoices.empty}</p>
        </div>
      </Card>
    );
  }
  // The invoice list renders through the design system's table (design-system
  // change order rev 10); the row classes keep the prototype's text styles.
  const columns: TableColumn<BillingInvoiceView>[] = [
    { key: 'date', header: 'Date', width: '120px', cell: (row) => <span>{row.date}</span> },
    {
      key: 'what',
      header: 'What',
      cell: (row) => <span className="bl-invoice-what">{row.what}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => <b className="bl-invoice-amount">{row.amount}</b>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <Chip tone={row.chip.tone}>{row.chip.words}</Chip>,
    },
    { key: 'receipt', header: 'Receipt', cell: (row) => <ReceiptDialog invoice={row} /> },
  ];
  return (
    <Card style={{ padding: 0 }}>
      <div className="bl-invoices">
        <h2 className="bl-head">Invoices</h2>
        <Table
          columns={columns}
          rows={view.invoices.rows}
          rowKey={(row) => row.id}
          label="Invoices"
          headerHidden
          className="bl-invoice-table"
        />
      </div>
    </Card>
  );
}

function Side({ view }: { view: BillingView }) {
  return (
    <div className="bl-side">
      {/* card.css defines pg-card--ink, but Card's 'on-ink' surface emits
          pg-card--on-ink, which no stylesheet defines; carry the ink look
          here until the design-system owner reconciles the two. */}
      <Card
        surface="on-ink"
        style={{
          background: 'var(--ink)',
          borderColor: 'var(--ink)',
          color: 'var(--ground)',
          gap: 'var(--space-4)',
        }}
      >
        <div className="bl-seats">
          <h2>{view.side.seatsHeading}</h2>
          <p>{view.side.seatsWords}</p>
          <Link className="bl-ink-link" href="/team">
            Open Team
          </Link>
        </div>
      </Card>
      <Card>
        <div className="bl-plans">
          <h2 className="bl-head">Plans</h2>
          {view.side.plansRows.map((row) => (
            <div className="bl-plan-row" key={row.name}>
              <div className="bl-plan-row-head">
                <b>{row.name}</b>
                {/* mailto stays a raw anchor: next/link is for in-app routes. */}
                {row.isCurrent ? <Chip tone="violet">Your plan</Chip> : null}
                {row.priceIsLink ? (
                  <a className="pg-link bl-plan-price" href={AIRFORCE_MAILTO}>
                    {row.price}
                  </a>
                ) : (
                  <span className="bl-plan-price">{row.price}</span>
                )}
              </div>
              <p className="bl-plan-desc">{row.desc}</p>
            </div>
          ))}
          <Link className="pg-link" href="/#pricing">
            Compare plans
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { db, organizationId, member } = await requireWorkspaceContext();
  const { user } = await requireAuthSession();
  const params = await searchParams;
  const [workspace, subscription, cardRow, invoices, members] = await Promise.all([
    getOrganization(db, organizationId),
    getOrCreateSubscription(db, organizationId),
    getCard(db, organizationId),
    listInvoices(db, organizationId),
    listMembersWithUsers(db, organizationId),
  ]);
  if (!workspace) {
    redirect('/onboarding');
  }
  const owner = members.find((member) => member.role === 'owner');
  const view = billingView({
    subscription,
    card: cardRow ? { brand: cardRow.brand, last4: cardRow.last4 } : null,
    invoices,
    viewerRole: member.role,
    members,
    workspaceName: workspace.name,
    manager: { name: owner?.name ?? user.name, email: owner?.email ?? user.email },
    event: eventOf(params.event),
    now: new Date(),
  });
  // W-75: the cancel dialog names this workspace, and names the day a
  // paid period runs to. A trial has no paid day yet, so the dialog's
  // fallback wording stands in.
  const runsUntil = subscription.currentPeriodEnd
    ? formatBillingDay(subscription.currentPeriodEnd)
    : null;
  const failure = failureOf(params.error);

  return (
    <div className="bl">
      <h1 className="bl-title">Billing</h1>
      <div className="bl-band">
        <div className="bl-main">
          {failure ? <FailureBanner failure={failure} /> : null}
          {view.kind === 'owner' ? (
            <>
              <Banner view={view} workspaceName={workspace.name} runsUntil={runsUntil} />
              <PlanCard card={view.planCard} workspaceName={workspace.name} runsUntil={runsUntil} />
              <Invoices view={view} />
            </>
          ) : (
            <PlanCard card={view.planCard} workspaceName={workspace.name} runsUntil={runsUntil} />
          )}
        </div>
        <Side view={view} />
      </div>
    </div>
  );
}
