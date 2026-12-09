import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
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
import { resolveWorkspaceId } from '@/core/workspace';
import { conversationMeter, overLimitInboxNotice } from '@/core/billing/conversations';
import { getOrCreateSubscription } from '@/data-access/billing';
import type { PlanId } from '@/core/billing/plans';
import { listConversationSubjects, listOpenHunches } from '@/data-access/flocks';
import { getDb } from '@/db';
import { EmptyState } from '../../../../../design/system/components/EmptyState';
import { dismissHunchAction } from '@/app/(app)/flocks/dismiss-hunch-action';
import { makeFlockFromHunchAction } from '@/app/(app)/flocks/make-flock-action';
import { HunchBanner } from '@/features/flocks/HunchBanner';
import { hunchBannerLine } from '@/features/flocks/view';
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

  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);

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
      ? listInboxRows(db, organizationId, filter)
      : listPigeonholeRows(db, organizationId, holeSummary!.id, filter),
    isAll
      ? countInboxRows(db, organizationId, filter)
      : countPigeonholeRows(db, organizationId, holeSummary!.id, filter),
    getOrCreateSubscription(db, organizationId),
  ]);

  // The over-limit notice (W-67): messages keep arriving, but Ami stops
  // sorting and drafting past Fledgling's limit. It rides the main inbox
  // only, like the hunch banner — a workspace-wide state, so a filtered
  // queue does not announce it where the rows can hide.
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

  // Ami's hunch banner rides the main inbox only (K-2): a hunch is
  // workspace-wide, so a single pigeonhole's filtered queue would show a
  // banner about problems its filter hides. The flocks page mounts the
  // same banners; the actions are the flocks route's own server actions.
  const openHunches = isAll ? await listOpenHunches(db, organizationId) : [];
  const banners = await Promise.all(
    openHunches.map(async (hunch) => {
      const subjects = await listConversationSubjects(
        db,
        organizationId,
        hunch.sampleConversationIds ?? [],
      );
      return {
        hunchId: hunch.id,
        sampleSize: hunch.sampleSize,
        line: hunchBannerLine(hunch.sampleSize, subjects[0] ?? 'the same problem'),
      };
    }),
  );

  const filters = FILTERS.map((choice) => ({
    key: choice.key,
    label: choice.label,
    pressed: choice.key === filter,
    href: `/inbox/${hole}?filter=${choice.key}`,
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
    rows.length >= limit ? `/inbox/${hole}?filter=${filter}&limit=${nextLimit}` : undefined;

  return (
    <div className="pg-inbox" data-open="list">
      <div className="pg-inbox-list">
        {banners.map((banner) => (
          <HunchBanner
            key={banner.hunchId}
            hunchId={banner.hunchId}
            sampleSize={banner.sampleSize}
            line={banner.line}
            makeFlock={makeFlockFromHunchAction}
            dismissHunch={dismissHunchAction}
          />
        ))}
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
