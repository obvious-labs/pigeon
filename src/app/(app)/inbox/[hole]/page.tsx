import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  EMPTY_QUEUE_TITLE,
  emptyHoleQueueWords,
  emptyQueueWords,
  FILTER_EMPTY_WORDS,
  FIRST_DAY_CHECKLIST,
  FIRST_DAY_TITLE,
  GENERIC_EMPTY_QUEUE,
  NEEDS_A_HUMAN_QUEUE_SUB,
  NO_CONVERSATION_OPEN,
  firstDayMailto,
  gmailFreshnessWords,
} from '@/core/conversations/copy';
import { FILTERS, parseFilter } from '@/core/conversations/filters';
import {
  countInboxRows,
  countPigeonholeRows,
  countWorkspaceConversations,
  getInboxSidebar,
  listInboxRows,
  listPigeonholeRows,
} from '@/core/conversations/queue';
import { conversationMeter, overLimitInboxNotice } from '@/core/billing/conversations';
import { getOrCreateSubscription } from '@/core/billing/data';
import { getConnectorByKind } from '@/core/inbox/data';
import type { PlanId } from '@/core/billing/plans';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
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
  // A bad address renders the (app) 404 screen, but its tab title must not
  // echo the URL (the Dec 9 retest): every bad signed-in address reads
  // "Page not found · Pigeon", never the misspelling itself.
  if (hole !== 'all') {
    const { db, organizationId } = await requireWorkspaceContext();
    const sidebar = await getInboxSidebar(db, organizationId);
    if (!sidebar.pigeonholes.some((candidate) => candidate.nameKey === hole)) {
      // Absolute, pinning the exact tab title "Page not found · Pigeon" for
      // every bad signed-in address, never the URL segment — the same '·'
      // separator every other page composes through the root template.
      return { title: { absolute: 'Page not found · Pigeon' } };
    }
  }
  const name = hole === 'all' ? 'Inbox' : hole;
  return { title: name };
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

  const [rows, count, heldConversations, subscription] = await Promise.all([
    isAll
      ? listInboxRows(db, organizationId, filter, limit)
      : listPigeonholeRows(db, organizationId, holeSummary!.id, filter, limit),
    isAll
      ? countInboxRows(db, organizationId, filter)
      : countPigeonholeRows(db, organizationId, holeSummary!.id, filter),
    countWorkspaceConversations(db, organizationId),
    getOrCreateSubscription(db, organizationId),
  ]);
  const firstDay = heldConversations === 0;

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
  // The signed-in person's zone words the snoozed chips, like the open
  // thread's notice; UTC stands in off Vercel.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const views: QueueRowView[] = rows.map((row) =>
    toQueueRowView(
      row,
      holesById.get(row.pigeonholeId) ?? holeView,
      now,
      // D-1 (Dec 9 sweep): the row opens beside the list you came from —
      // this queue's own hole segment and the current filter — so the
      // Inbox list never swaps to the row's pigeonhole list.
      { listKey: hole, filter: FILTERS.find((choice) => choice.key === filter)!.urlKey },
      timeZone,
    ),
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

  // Day one (woc_empty1): the workspace has never held a conversation, so
  // the main inbox draws the checklist instead of the generic empty words
  // — the three ways first mail arrives, and the Gmail freshness line when
  // Gmail is connected. A pigeonhole's queue keeps its own empty words.
  const gmail = firstDay ? ((await getConnectorByKind(db, organizationId, 'gmail')) ?? null) : null;
  const empty = firstDay
    ? {
        title: FIRST_DAY_TITLE,
        words: FILTER_EMPTY_WORDS[filter],
        checklist: [
          {
            words: 'Send yourself a message',
            hint: 'A test message follows the same road as real mail and lands here, sorted.',
            href: firstDayMailto(gmail?.externalAccount ?? null),
            action: 'Open a draft',
          },
          ...FIRST_DAY_CHECKLIST,
        ],
        fresh: gmail?.lastSyncedAt
          ? gmailFreshnessWords(new Date(gmail.lastSyncedAt), now)
          : undefined,
      }
    : !isAll && filter === 'needs_you'
      ? {
          title: EMPTY_QUEUE_TITLE,
          words: emptyQueueWords(holeView.name, holeView.open),
        }
      : !isAll && filter === 'all'
        ? // The Dec 10 retest: an empty hole has no filter to fail to match,
          // so the All filter names the hole instead of the filter words.
          { title: GENERIC_EMPTY_QUEUE.title, words: emptyHoleQueueWords(holeView.name) }
        : { title: GENERIC_EMPTY_QUEUE.title, words: GENERIC_EMPTY_QUEUE.words };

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
      {/* D-2 (Dec 9 sweep): the list column never takes the full width —
      the 'No conversation open' pane fills the rest at every size, so the
      rows keep the prototype's proportions before anything is opened. */}
      <EmptyState role="status" title={NO_CONVERSATION_OPEN.title}>
        {NO_CONVERSATION_OPEN.words}
      </EmptyState>
    </div>
  );
}
