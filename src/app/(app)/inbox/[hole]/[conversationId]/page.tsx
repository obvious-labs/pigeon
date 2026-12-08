import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import { getConversationDetail } from '@/core/conversations/detail';
import { getInboxSidebar, listInboxRows, listPigeonholeRows } from '@/core/conversations/queue';
import { snoozeOptions } from '@/core/conversations/snooze';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { ConversationScreen } from '@/features/inbox/ConversationScreen';
import { customerFactRows, toQueueRowView, toThreadMessageViews } from '@/features/inbox/view';

/**
 * The conversation page (W-16, W-17): the open thread beside the queue it
 * came from. Snooze wording is computed at request time, so "Later today"
 * stays honest whenever the page renders.
 */
interface ConversationPageProps {
  params: Promise<{ hole: string; conversationId: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Conversation - Pigeon' };
}

const QUEUE_LIMIT = 50;

export default async function ConversationPage({ params }: ConversationPageProps) {
  const { hole: holeParam, conversationId } = await params;
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);

  const [detail, sidebar] = await Promise.all([
    getConversationDetail(db, organizationId, conversationId),
    getInboxSidebar(db, organizationId),
  ]);
  if (!detail) {
    notFound();
  }

  const isAll = holeParam === 'all';
  const holeSummary = isAll
    ? null
    : sidebar.pigeonholes.find((candidate) => candidate.nameKey === holeParam);
  if (!isAll && !holeSummary) {
    notFound();
  }

  const rows = await (isAll
    ? listInboxRows(db, organizationId, 'all')
    : listPigeonholeRows(db, organizationId, holeSummary!.id, 'all'));
  const holesById = new Map(sidebar.pigeonholes.map((candidate) => [candidate.id, candidate]));
  const holeView = holeSummary ?? {
    id: '',
    name: 'Inbox',
    nameKey: 'all',
    color: '',
    open: 0,
  };
  const now = new Date();
  const queueRows = rows
    .slice(0, QUEUE_LIMIT)
    .map((row) => toQueueRowView(row, holesById.get(row.pigeonholeId) ?? holeView, now));

  const snoozeChoices = snoozeOptions(now).map((choice) => ({
    key: choice.key,
    label: choice.label,
  }));
  const moveTargets = sidebar.pigeonholes
    .filter((candidate) => candidate.id !== detail.pigeonhole.id)
    .map((candidate) => ({ id: candidate.id, name: candidate.name }));

  return (
    <ConversationScreen
      backHref={isAll ? '/inbox/all' : `/inbox/${holeParam}`}
      queue={{
        title: isAll ? 'Inbox' : holeView.name,
        count: `${holeView.open} open`,
        filters: [],
        rows: queueRows,
        activeHref: `/inbox/${holeParam}/${detail.id}`,
      }}
      conversation={{
        subject: detail.subject,
        holeName: detail.pigeonhole.name,
        sortNote:
          detail.sortConfidence === null ? null : `Sorted by Ami, ${detail.sortConfidence}% sure`,
        messages: toThreadMessageViews(detail),
        draftBody: detail.draft?.body ?? null,
        isDone: detail.status === 'done',
        snoozedUntil: null,
      }}
      tools={{
        conversationId: detail.id,
        snoozeChoices,
        moveTargets,
      }}
      details={{
        name: detail.customer.name,
        email: detail.customer.email,
        facts: customerFactRows(detail.customer),
      }}
    />
  );
}
