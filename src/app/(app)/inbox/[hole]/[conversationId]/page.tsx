import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import {
  doneNotice,
  NEEDS_A_HUMAN_QUEUE_SUB,
  promisedReplyChip,
  snoozedNotice,
} from '@/core/conversations/copy';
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

  // The notices under the thread and the header chips, worded at request
  // time so the snooze stays honest whenever the page renders.
  const snoozedUntil =
    detail.snoozedUntil !== null && detail.snoozedUntil.getTime() > now.getTime()
      ? detail.snoozedUntil
      : null;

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
        sub: holeSummary?.nameKey === 'needs-a-human' ? NEEDS_A_HUMAN_QUEUE_SUB : undefined,
        filters: [],
        rows: queueRows,
        activeHref: `/inbox/${holeParam}/${detail.id}`,
      }}
      conversation={{
        subject: detail.subject,
        holeName: detail.pigeonhole.name,
        sortNote:
          detail.sortConfidence === null ? null : `Sorted by Ami, ${detail.sortConfidence}% sure`,
        assigneeName: detail.assignedTo?.name ?? null,
        promisedChip: promisedReplyChip(detail.holdingReplySentAt, now),
        messages: toThreadMessageViews(detail),
        draftBody: detail.draft?.body ?? null,
        isDone: detail.status === 'done',
        snoozedNotice: snoozedUntil
          ? snoozedNotice(snoozedUntil, now, detail.pigeonhole.name, detail.customer.name)
          : null,
        doneNotice: detail.status === 'done' ? doneNotice(detail.customer.name) : null,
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
