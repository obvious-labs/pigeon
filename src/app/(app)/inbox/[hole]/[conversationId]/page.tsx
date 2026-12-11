import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import { requireWorkspaceContext } from '@/auth/workspace';
import {
  doneNotice,
  NEEDS_A_HUMAN_QUEUE_SUB,
  promisedReplyChip,
  snoozedNotice,
  sortAttributionChip,
} from '@/core/conversations/copy';
import { formatSnoozedUntil, replyAddresseeOf } from '@/core/conversations/format';
import { getConversationDetail } from '@/core/conversations/detail';
import { countCustomerConversations } from '@/core/customers/data';
import { listMembersWithUsers } from '@/core/team/data';
import { getInboxSidebar, listInboxRows, listPigeonholeRows } from '@/core/conversations/queue';
import { FILTERS, parseFilter } from '@/core/conversations/filters';
import { snoozeOptions } from '@/core/conversations/snooze';
import { firstNameOf } from '@/core/shared/names';
import { isSyntheticVisitorEmail } from '@/core/shared/visitor-identity';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { headers } from 'next/headers';
import { amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { flushDueDraftForConversationWithinBudget } from '@/core/ami/send';
import type { AnswerAreaProps } from '@/features/inbox/AnswerArea';
import { ConversationScreen } from '@/features/inbox/ConversationScreen';
import {
  assigneeChipOf,
  customerFactRows,
  customerSpokeLast,
  toDraftCardView,
  toEvidenceView,
  toHandoffNoteView,
  toHumanReplyView,
  toLoopInView,
  toLowConfidenceView,
  toQueueRowView,
  toConnectedView,
  toEarlierView,
  toThreadMessageViews,
  toWhosOnItView,
  loopInLogTime,
} from '@/features/inbox/view';
import { EraseCustomerControl } from '@/features/inbox/EraseCustomerControl';
import { AMI_COPY } from '@/core/ami/copy';

/**
 * The conversation page (W-16, W-17): the open thread beside the queue it
 * came from. Snooze wording is computed at request time, so "Later today"
 * stays honest whenever the page renders.
 *
 * D-1 (Dec 9 sweep): the address carries the list's own hole segment and
 * the current filter, so the queue beside the thread is the same list the
 * person was scanning — /inbox/all/<id>?filter=needs-you keeps the Inbox
 * list and its heading, never swaps to the row's pigeonhole queue.
 */
interface ConversationPageProps {
  params: Promise<{ hole: string; conversationId: string }>;
  searchParams: Promise<{ filter?: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Conversation' };
}

const QUEUE_LIMIT = 50;

export default async function ConversationPage({ params, searchParams }: ConversationPageProps) {
  const { hole: holeParam, conversationId } = await params;
  const { filter: filterParam } = await searchParams;
  const filter = parseFilter(filterParam);
  const { db, organizationId } = await requireWorkspaceContext();
  // The composer's "Sends from ..." note words the signed-in person's
  // name — the one field the workspace context deliberately does not carry.
  const session = await requireAuthSession();

  // A send whose undo window closed while nobody was watching goes out
  // before the screen reads the draft, so what renders is the true state
  // (the cron is the catch-all; this is the person's catch-up). The Gmail
  // connection rides the consent token and the Slack connection the bot
  // token the callbacks stored (W-39, C-11). The flush races a render
  // budget: its stale-send sweep is an UPDATE over sending drafts, and a
  // lock another session holds on one must not suspend this render past
  // the loading boundary (the stuck-Loading fix, 2026-12-09) — the
  // dispatch cron is the catch-all when the budget loses.
  await flushDueDraftForConversationWithinBudget(db, amiLiveConnectorsForOrganization, {
    organizationId,
    conversationId,
  });
  const [detail, sidebar, members] = await Promise.all([
    getConversationDetail(db, organizationId, conversationId),
    getInboxSidebar(db, organizationId),
    listMembersWithUsers(db, organizationId),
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
    ? listInboxRows(db, organizationId, filter)
    : listPigeonholeRows(db, organizationId, holeSummary!.id, filter));
  const holesById = new Map(sidebar.pigeonholes.map((candidate) => [candidate.id, candidate]));
  const holeView = holeSummary ?? {
    id: '',
    name: 'Inbox',
    nameKey: 'all',
    color: '',
    open: 0,
  };
  const now = new Date();
  // D-1: the rows beside the thread carry this list's own hole segment and
  // filter, so every row here re-opens in place, and the back link names
  // the list you came from, filter included.
  const filterUrlKey = FILTERS.find((choice) => choice.key === filter)!.urlKey;
  const filterQuery = filter === 'all' ? '' : `?filter=${filterUrlKey}`;
  const listHref = `/inbox/${holeParam}${filterQuery}`;
  // The words render in the viewer's zone (the request's region, per
  // Vercel's header) so "Later today" means the reader's today; off
  // Vercel the demo workspace's UTC stands, as the fake clock expects.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const queueRows = rows
    .slice(0, QUEUE_LIMIT)
    .map((row) =>
      toQueueRowView(
        row,
        holesById.get(row.pigeonholeId) ?? holeView,
        now,
        { listKey: holeParam, filter: filterUrlKey },
        timeZone,
      ),
    );

  // The notices under the thread and the header chips, worded at request
  // time so the snooze stays honest whenever the page renders.
  const snoozedUntil =
    detail.snoozedUntil !== null && detail.snoozedUntil.getTime() > now.getTime()
      ? detail.snoozedUntil
      : null;

  const snoozeChoices = snoozeOptions(now, timeZone).map((choice) => ({
    key: choice.key,
    label: choice.label,
  }));
  const moveTargets = sidebar.pigeonholes
    .filter((candidate) => candidate.id !== detail.pigeonhole.id)
    .map((candidate) => ({ id: candidate.id, name: candidate.name }));

  // The answer-work area under the thread (W-22..W-28, W-31): evidence,
  // draft states, low-confidence and pause. The person's name words the
  // composer's "Sends from ..." note.
  const personName = session.user.name ?? 'You';
  // The erasure act (issue #332): owners only, with the customer's
  // conversation count read fresh so the dialog's words are true.
  const isOwner = members.some(
    (candidate) => candidate.userId === session.user.id && candidate.role === 'owner',
  );
  const conversationCount = isOwner
    ? await countCustomerConversations(db, organizationId, detail.customer.id)
    : 0;
  // The thread's clocks and the loop-in log lines read the same zone the
  // snooze words already use (TZ-1): an 11:19 PM Eastern evening never
  // renders as "4:19 AM".
  const humanReply = toHumanReplyView(detail, timeZone);
  const answer: AnswerAreaProps = {
    conversationId: detail.id,
    evidence: toEvidenceView(detail.facts),
    card: toDraftCardView(detail, personName),
    lowConfidence: toLowConfidenceView(detail),
    paused: detail.pigeonhole.autonomy === 'never' || detail.pigeonhole.autonomy === 'no_reply',
    // The Needs-a-human states (W-37): the handoff note's presence, not the
    // pause alone, decides which prototype's states this screen draws.
    handoff: detail.handoff !== null,
    moveTargets,
    // W-5: the composer labels the addressee truthfully — a person's first
    // name, the chat visitor's whole name.
    replyAddressee: replyAddresseeOf(detail.customer.name),
    personFirstName: firstNameOf(personName),
    holeName: detail.pigeonhole.name,
    humanReply,
    // The answer surface follows who spoke last — a
    // customer follow-up after a person's reply re-opens the reply bar.
    customerSpokeLast: customerSpokeLast(detail),
    loopIn: toLoopInView(detail),
  };

  // The loop-in log lines under the thread (W-38): who looped whom in,
  // with the hour and the nobody-was-emailed promise.
  const logLines = (detail.handoff?.loopIns ?? []).map((loopIn) =>
    AMI_COPY.loopInLogLine(
      // The detail rows carry the act's moment; the line words it like the
      // prototype's thread meta, in the viewer's zone (TZ-1).
      loopInLogTime(loopIn.at, timeZone),
      loopIn.actorName ? firstNameOf(loopIn.actorName) : 'Ami',
      firstNameOf(loopIn.loopedInName),
    ),
  );

  return (
    <ConversationScreen
      backHref={listHref}
      queue={{
        title: isAll ? 'Inbox' : holeView.name,
        count: `${holeView.open} open`,
        sub: holeSummary?.nameKey === 'needs-a-human' ? NEEDS_A_HUMAN_QUEUE_SUB : undefined,
        filters: FILTERS.map((choice) => ({
          key: choice.key,
          label: choice.label,
          pressed: choice.key === filter,
          href: `/inbox/${holeParam}?filter=${choice.urlKey}`,
        })),
        rows: queueRows,
        activeHref: `/inbox/${holeParam}/${detail.id}${filterQuery}`,
      }}
      conversation={{
        subject: detail.subject,
        holeName: detail.pigeonhole.name,
        sortNote: sortAttributionChip(
          detail.sortConfidence,
          detail.lastPersonMove?.movedByName ?? null,
        ),
        assigneeName: assigneeChipOf(detail.assignedTo?.name ?? null),
        // A snoozed header says so beside the subject (CK-5) — the notice
        // alone sat at the bottom, where the state was easy to miss.
        snoozedChip: snoozedUntil
          ? `Snoozed until ${formatSnoozedUntil(snoozedUntil, now, timeZone)}`
          : null,
        promisedChip: promisedReplyChip(detail.holdingReplySentAt, humanReply !== null),
        sentByChip: humanReply ? AMI_COPY.sentByChip(humanReply.who) : null,
        messages: toThreadMessageViews(detail, timeZone),
        logLines,
        handoffNote: toHandoffNoteView(detail),
        isDone: detail.status === 'done',
        // A synthesized "Chat visitor …" row is not a name to quote back;
        // the notices read the product's word for an unnamed visitor (CK-5).
        snoozedNotice: snoozedUntil
          ? snoozedNotice(
              snoozedUntil,
              now,
              detail.pigeonhole.name,
              isSyntheticVisitorEmail(detail.customer.email) ? null : detail.customer.name,
              timeZone,
            )
          : null,
        doneNotice:
          detail.status === 'done'
            ? doneNotice(
                isSyntheticVisitorEmail(detail.customer.email) ? null : detail.customer.name,
              )
            : null,
        answer,
      }}
      tools={{
        conversationId: detail.id,
        isSnoozed: snoozedUntil !== null,
        isAssigned: detail.assignedTo !== null,
        snoozeChoices,
        moveTargets,
        // #267: the Move menu shows where the conversation already is,
        // marked current; picking it is a no-change, never a fake move.
        currentPigeonhole: { id: detail.pigeonhole.id, name: detail.pigeonhole.name },
        assignTargets: members.map((member) => ({ id: member.userId, name: member.name })),
      }}
      details={{
        name: detail.customer.name,
        email: detail.customer.email,
        company: detail.customer.company,
        facts: customerFactRows(detail.customer),
        connected: toConnectedView(detail.customer),
        earlier: toEarlierView(detail.earlier),
        whosOnIt: toWhosOnItView(detail),
        // The owner's erasure act (issue #332): the count comes from the
        // rows, so the dialog's words are true at render time. Non-owners
        // get no control at all; the action checks the role again.
        eraseCustomer: isOwner ? (
          <EraseCustomerControl
            customerId={detail.customer.id}
            customerName={detail.customer.name}
            conversationCount={conversationCount}
          />
        ) : undefined,
      }}
    />
  );
}
