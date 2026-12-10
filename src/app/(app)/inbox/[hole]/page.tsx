import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  EMPTY_QUEUE_TITLE,
  emptyQueueWords,
  GENERIC_EMPTY_QUEUE,
  NEEDS_A_HUMAN_QUEUE_SUB,
  NO_CONVERSATION_OPEN,
} from '@/core/conversations/copy';
import { FILTERS, parseFilter } from '@/core/conversations/filters';
import {
  countInboxRows,
  countPigeonholeRows,
  getInboxSidebar,
  listInboxRows,
  listPigeonholeRows,
} from '@/core/conversations/queue';
import { conversationMeter, overLimitInboxNotice } from '@/core/billing/conversations';
import { getOrCreateSubscription } from '@/core/billing/data';
import type { PlanId } from '@/core/billing/plans';
import { EmptyState } from '@design/components/EmptyState';
import { QueueScreen } from '@/features/inbox/QueueScreen';
import { toQueueRowView } from '@/features/inbox/view';
import type { QueueRowView } from '@/features/inbox/view';

/**
 * The queue page (W-14, W-15): /inbox/all is the main inbox, /inbox/{hole}
 * one pigeonhole's queue. The filter lives in the URL, so a filtered queue
 * survives a reload and is shareable; Show more pages through ?limit.
 */
interface QueuePageProps {
  params: Promise<{ hole: string }>;
  searchParams: Promise<{ filter?: string; limit?: string }>;
}

const DEFAULT_LIMIT = 50;

function toLimit(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < DEFAULT_LIMIT) {
    return DEFAULT_LIMIT;
  }
  return Math.min(parsed, 500);
}

export async function generateMetadata({ params }: QueuePageProps): Promise<Metadata> {
  const { hole } = await params;
  const name = hole === 'all' ? 'Inbox' : hole;
  return { title: `${name} - Pigeon` };
}

export default async function QueuePage({ params, searchParams }: QueuePageProps) {
  const { hole } = await params;
  const { filter: filterParam, limit: limitParam } = await searchParams;
  const filter = parseFilter(filterParam);
  const limit = toLimit(limitParam);

  const { db, organizationId } = await requireWorkspaceContext();

  const sidebar = await getInboxSidebar(db, organizationId);
  const isAll = hole === 'all';
  const holeSummary = isAll
    ? null
    : sidebar.pigeonholes.find((candidate) => candidate.nameKey === hole);
  if (!isAll && !holeSummary) {
    notFound();
  }
  const holeView = holeSummary ?? { id: '', name: 'Inbox', nameKey: 'all', color: '', open: 0 };

  const [rows, count, subscription] = await Promise.all([
    isAll
      ? listInboxRows(db, organizationId, filter, limit)
      : listPigeonholeRows(db, organizationId, holeSummary!.id, filter, limit),
    isAll
      ? countInboxRows(db, organizationId, filter)
      : countPigeonholeRows(db, organizationId, holeSummary!.id, filter),
    getOrCreateSubscription(db, organizationId),
  ]);

  // The over-limit notice (W-67): messages keep arriving, but Ami stops
  // sorting and drafting past Fledgling's limit. It rides the main inbox
  // only — a workspace-wide state, so a filtered queue does not announce
  // it where the rows can hide.
  const meter = conversationMeter({
    plan: subscription.plan as PlanId,
    conversationsUsed: subscription.conversationsUsed,
  });
  const overLimit = isAll ? (overLimitInboxNotice(meter) ?? undefined) : undefined;

  // Queue rows carry a pigeonhole id; the sidebar's hole list turns that
  // into each row's own queue address (W-15's marker and link).
  const holesById = new Map(sidebar.pigeonholes.map((candidate) => [candidate.id, candidate]));
  const now = new Date();
  const views: QueueRowView[] = rows.map((row) =>
    toQueueRowView(row, holesById.get(row.pigeonholeId) ?? holeView, now),
  );

  // Hunch banners live on the Flocks screen only (the prototype's
  // flock.html draws them below the title; answer.html's inbox draws
  // none) — the inbox list renders the queue rows alone.

  // CK-13: the pill and Show-more addresses carry the hyphenated filter
  // spelling, matching the pigeonholes' address style.
  const filters = FILTERS.map((choice) => ({
    key: choice.key,
    label: choice.label,
    pressed: choice.key === filter,
    href: `/inbox/${hole}?filter=${choice.urlKey}`,
  }));

  // The prototype's #inbox-empty-queue draws a pigeonhole's queue empty on
  // the Needs-you filter with its own words, the count naming the hole's
  // open conversations. The pairs it does not draw keep the generic words.
  const empty =
    !isAll && filter === 'needs_you'
      ? {
          title: EMPTY_QUEUE_TITLE,
          words: emptyQueueWords(holeView.name, holeView.open),
        }
      : GENERIC_EMPTY_QUEUE;

  const nextLimit = limit + DEFAULT_LIMIT;
  const showMoreHref =
    rows.length >= limit
      ? `/inbox/${hole}?filter=${FILTERS.find((choice) => choice.key === filter)!.urlKey}&limit=${nextLimit}`
      : undefined;

  return (
    <div className="pg-inbox" data-open="list">
      <div className="pg-inbox-list">
        <QueueScreen
          title={isAll ? 'Inbox' : holeView.name}
          count={filter === 'done' ? `${count} done` : `${count} open`}
          sub={holeSummary?.nameKey === 'needs-a-human' ? NEEDS_A_HUMAN_QUEUE_SUB : undefined}
          filters={filters}
          rows={views}
          empty={empty}
          showMoreHref={showMoreHref}
          notice={overLimit}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState role="status" title={NO_CONVERSATION_OPEN.title}>
          {NO_CONVERSATION_OPEN.words}
        </EmptyState>
      ) : null}
    </div>
  );
}
