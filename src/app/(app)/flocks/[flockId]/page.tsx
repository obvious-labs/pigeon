import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Card } from '../../../../../design/system/components/Card';
import { Chip } from '../../../../../design/system/components/Chip';
import { Steps } from '../../../../../design/system/patterns/flocks/steps/Steps';
import { requireAuthSession } from '@/auth/session';
import {
  ARRIVALS_LABEL,
  LINKED_ISSUE_HEADING,
  NEWEST_FIRST_LABEL,
  NO_ISSUE_LINKED,
  OTHER_FLOCKS_LABEL,
  PEOPLE_IN_THIS_FLOCK,
  RETRY_MISSED_HEADING,
  RETURN_FLIGHT_PREVIEW_LABEL,
  SAID_SO_FAR_EMPTY,
  SAID_SO_FAR_EXPLAINER,
  SAID_SO_FAR_HEADING,
  WHO_IS_IN_LABEL,
  issueStatusLabel,
  partialRetryLine,
  showOtherLabel,
} from '@/core/flocks/copy';
import { resolveWorkspaceId } from '@/core/workspace';
import { displayCustomerName } from '@/core/conversations/format';
import {
  getFlock,
  getFlockIssue,
  getReturnFlight,
  getReturnFlightLastEvent,
  listFlockMembers,
  listFlockUpdates,
  listFlocks,
  listReturnFlightNotes,
  getPigeonholeName,
} from '@/data-access/flocks';
import { getDb } from '@/db';
import { LinkIssueForm } from '@/features/flocks/LinkIssueForm';
import { RetryMissedNotes } from '@/features/flocks/RetryMissedNotes';
import { ReturnFlightSwitch } from '@/features/flocks/ReturnFlightSwitch';
import { UpdateComposer } from '@/features/flocks/UpdateComposer';
import {
  arrivalCounts,
  flockUpdateLine,
  issueChipTone,
  issueProgressStepsFromDates,
  memberVia,
  miniBarHeights,
  returnFlightView,
  sinceChipWord,
  teamsChipLabel,
  trendWord,
} from '@/features/flocks/view';
import { linkIssueAction } from '../link-issue-action';
import { retryMissedNotesAction } from '../retry-missed-notes-action';
// The prototype styles for this screen live in the shared Flocks sheet;
// import it here so direct loads (no list-page navigation) get the styles.
import '@/features/flocks/flocks.css';
import { sendFlockUpdateAction } from '../send-update-action';
import { setReturnFlightAction } from '../set-return-flight-action';

/**
 * The flock detail page (K-4 to K-12): the people and teams in the flock
 * with their quotes, the linked issue and its progress, and the Return
 * flight card with its preview. The prototype draws no event log on this
 * card, so the page does not either.
 */

export default async function FlockDetailPage({
  params,
}: {
  params: Promise<{ flockId: string }>;
}) {
  const { flockId } = await params;
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    notFound();
  }
  const flock = await getFlock(db, organizationId, flockId);
  if (!flock) {
    notFound();
  }

  const now = new Date();
  const [members, issue, flight] = await Promise.all([
    listFlockMembers(db, organizationId, flockId),
    getFlockIssue(db, organizationId, flockId),
    getReturnFlight(db, organizationId, flockId),
  ]);
  const [notes, updates, others, lastEvent] = await Promise.all([
    flight ? listReturnFlightNotes(db, organizationId, flight.id) : Promise.resolve([]),
    listFlockUpdates(db, organizationId, flockId),
    listFlocks(db, organizationId),
    flight ? getReturnFlightLastEvent(db, organizationId, flight.id) : Promise.resolve(null),
  ]);

  const told = notes.filter((note) => note.delivered).length;
  const missed = notes
    .filter((note) => !note.delivered)
    .map((note) => ({
      name:
        displayCustomerName(
          members.find((member) => member.conversationId === note.conversationId)?.customerName ??
            '',
        ) || 'A person',
      reason: note.failureReason ?? 'the note could not be delivered',
    }));
  const flightView = returnFlightView({
    armed: flight?.armed ?? false,
    issueNumber: issue?.issueNumber ?? null,
    memberCount: members.length,
    outcome: flight?.outcome ?? null,
    told,
    failed: flight?.failedCount ?? 0,
    missed,
    lastEvent: lastEvent
      ? { event: lastEvent.event, actorName: lastEvent.actorName, createdAt: lastEvent.createdAt }
      : null,
    // K-8's preview: the stored preview line, or the first member's own words.
    preview: flight?.notePreview
      ? { subject: flight.notePreview, body: members[0]?.firstMessageBody ?? '' }
      : null,
    now,
  });

  // The arrivals bars label their own days, oldest first (the prototype's).
  const arrivals = arrivalCounts(
    members.map((member) => member.lastMessageAt),
    now,
  );
  const dayNames = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ] as const;
  const shortNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
  const today = new Date(now);
  // The aria label names each day in full; the bars' own captions use the
  // short name, with ", so far" on today (the prototype's pair).
  const days = [3, 2, 1, 0].map((back) => {
    const day = new Date(today);
    day.setDate(day.getDate() - back);
    return { full: dayNames[day.getDay()]!, short: shortNames[day.getDay()]!, today: back === 0 };
  });

  const otherFlocks = others
    .filter((row) => row.flock.id !== flockId && row.flock.status === 'in_the_air')
    .slice(0, 4);

  // The breadcrumb's second word is the flock's pigeonhole (the prototype's
  // "Flocks / Bug"), from the first member's conversation.
  const holeName = members[0]
    ? ((await getPigeonholeName(db, organizationId, members[0].pigeonholeId)) ?? 'Flock')
    : 'Flock';
  const teamsLabel = teamsChipLabel(members.map((member) => member.company));

  // The member list shows the six the prototype quotes; the rest are one
  // quiet button away in spirit — the prototype's "Show the other N".
  const shownMembers = members.slice(0, 6);

  return (
    <main className="fl-page">
      <header className="fl-detail-head">
        <div className="fl-detail-words">
          <nav aria-label="Breadcrumb" className="fl-crumb">
            <Link href="/flocks">Flocks</Link> / {holeName ?? 'Flock'}
          </nav>
          <h1 className="pg-t-page">{flock.title}</h1>
          <div className="fl-chips">
            <Chip tone="neutral" size="lg">
              Started {sinceChipWord(flock.createdAt, now)}
            </Chip>
            {teamsLabel ? (
              <Chip tone="neutral" size="lg">
                {teamsLabel}
              </Chip>
            ) : null}
            {issue ? (
              <Chip tone={issueChipTone(issue.issueStatus)} size="lg">
                {issueStatusLabel(issue.issueStatus)}
              </Chip>
            ) : null}
          </div>
        </div>
        <p className="fl-people">
          <span className="pg-t-number pg-t-number--88">{members.length}</span>
          <span className="fl-people-words">{PEOPLE_IN_THIS_FLOCK}</span>
        </p>
      </header>
      <div className="fl-cols">
        <div className="fl-col-main">
          <Card>
            <div className="fl-card-head">
              <h2 className="pg-t-heading">{ARRIVALS_LABEL}</h2>
              <span className="pg-t-meta">{trendWord(arrivals)}</span>
            </div>
            <div
              role="img"
              aria-label={`Messages per day: ${days.map((day, index) => `${day.full} ${arrivals[index] ?? 0}`).join(', ')}`}
            >
              <div className="pg-bars pg-bars--150">
                {miniBarHeights(arrivals).map((height, index) => (
                  <div key={index}>
                    <span>{arrivals[index]}</span>
                    <i style={{ height: `${height}%` }} />
                    <span>{`${days[index]!.short}${days[index]!.today ? ', so far' : ''}`}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
          <section className="fl-members" aria-labelledby="fl-members-title">
            <div className="fl-card-head fl-members-head">
              <h2 id="fl-members-title" className="pg-t-heading">
                {WHO_IS_IN_LABEL}
              </h2>
              <span className="pg-t-meta">{NEWEST_FIRST_LABEL}</span>
            </div>
            <ul className="fl-member-rows">
              {shownMembers.map((member) => (
                <li key={member.conversationId} className="fl-member">
                  <Link
                    href={`/inbox/all/${member.conversationId}`}
                    className="fl-member-name pg-link"
                  >
                    {displayCustomerName(member.customerName)}
                  </Link>
                  <blockquote className="fl-member-quote">
                    {member.firstMessageBody ?? member.subject}
                  </blockquote>
                  <span className="pg-t-data fl-member-via">
                    {memberVia(member.channel, member.lastMessageAt, now)}
                  </span>
                </li>
              ))}
            </ul>
            {members.length > shownMembers.length ? (
              <div className="fl-member-more">
                <button className="pg-btn pg-btn--quiet" type="button">
                  {showOtherLabel(members.length - shownMembers.length)}
                </button>
              </div>
            ) : null}
          </section>
        </div>
        <div className="fl-col-side">
          <Card>
            <div className="fl-card-head">
              <h2 className="pg-t-heading">{LINKED_ISSUE_HEADING}</h2>
              {issue ? (
                <a
                  href={`https://github.com/${issue.repo}/issues/${issue.issueNumber}`}
                  className="pg-t-data fl-issue-link pg-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub #{issue.issueNumber}
                </a>
              ) : null}
            </div>
            {issue ? (
              <Steps
                steps={issueProgressStepsFromDates(
                  issue.issueStatus,
                  { reported: flock.createdAt, linked: issue.createdAt },
                  now,
                )}
              />
            ) : (
              <p className="fl-body">{NO_ISSUE_LINKED}</p>
            )}
            <LinkIssueForm
              flockId={flockId}
              defaultRepo={issue?.repo ?? 'birdseed/app'}
              link={linkIssueAction}
            />
          </Card>
          <section className="fl-flight" data-armed={flightView.armed ? 'true' : 'false'}>
            <div className="fl-card-head fl-flight-head">
              <h2 className="pg-t-heading">Return flight</h2>
              <ReturnFlightSwitch
                flockId={flockId}
                armed={flightView.armed}
                setFlight={setReturnFlightAction}
              />
            </div>
            <p aria-live="polite" className="fl-body">
              {flightView.words}
            </p>
            {flightView.offWords ? <p className="fl-body">{flightView.offWords}</p> : null}
            {flightView.preview ? (
              <div className="fl-preview">
                <p className="pg-t-label">{RETURN_FLIGHT_PREVIEW_LABEL}</p>
                <p className="fl-preview-subject">{flightView.preview.subject}</p>
                <p className="fl-preview-body">{flightView.preview.body}</p>
              </div>
            ) : null}
            {flightView.missed && flightView.missed.length > 0 ? (
              <>
                <h3 className="pg-t-heading">{RETRY_MISSED_HEADING}</h3>
                <ul className="fl-plain-list">
                  {flightView.missed.map((miss) => (
                    <li key={miss.name} className="fl-body">
                      {partialRetryLine(miss.name, miss.reason)}
                    </li>
                  ))}
                </ul>
                <RetryMissedNotes
                  flockId={flockId}
                  missedCount={flightView.missed.length}
                  retry={retryMissedNotesAction}
                />
              </>
            ) : null}
          </section>
          <Card>
            <h2 className="pg-t-heading">{SAID_SO_FAR_HEADING}</h2>
            {updates.length === 0 ? (
              <>
                <p className="fl-body">{SAID_SO_FAR_EMPTY}</p>
                <p className="fl-body">{SAID_SO_FAR_EXPLAINER}</p>
              </>
            ) : (
              <ul className="fl-updates">
                {updates.map((update) => (
                  <li key={update.id} className="fl-body">
                    {flockUpdateLine({
                      body: update.body,
                      sentByName: update.sentByName,
                      toldCount: update.toldCount,
                      createdAt: update.createdAt,
                      now,
                    })}
                  </li>
                ))}
              </ul>
            )}
            <UpdateComposer
              flockId={flockId}
              people={members.length}
              send={sendFlockUpdateAction}
            />
          </Card>
          <section className="fl-others" aria-labelledby="fl-others-title">
            <h2 id="fl-others-title" className="pg-t-label">
              {OTHER_FLOCKS_LABEL}
            </h2>
            <ul>
              {otherFlocks.map((row) => (
                <li key={row.flock.id}>
                  <Link href={`/flocks/${row.flock.id}`}>
                    <span>{row.flock.title}</span>
                    <span className="pg-t-data">{row.memberCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
