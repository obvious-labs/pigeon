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
  RETURN_FLIGHT_LOG_LABEL,
  RETURN_FLIGHT_PREVIEW_LABEL,
  SAID_SO_FAR_EMPTY,
  SAID_SO_FAR_HEADING,
  WHO_IS_IN_LABEL,
  issueStatusLabel,
  partialRetryLine,
} from '@/core/flocks/copy';
import { resolveWorkspaceId } from '@/core/workspace';
import { displayCustomerName } from '@/core/conversations/format';
import {
  getFlock,
  getFlockIssue,
  getReturnFlight,
  listFlockMembers,
  listFlockUpdates,
  listFlocks,
  listReturnFlightEvents,
  listReturnFlightNotes,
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
  issueProgressSteps,
  memberVia,
  returnFlightView,
  teamsChipLabel,
} from '@/features/flocks/view';
import { linkIssueAction } from '../link-issue-action';
import { retryMissedNotesAction } from '../retry-missed-notes-action';
import { sendFlockUpdateAction } from '../send-update-action';
import { setReturnFlightAction } from '../set-return-flight-action';

/**
 * The flock detail page (K-4 to K-12): the people and teams in the flock
 * with their quotes, the linked issue and its progress, the Return flight
 * card with its preview and log, and the flock-wide updates.
 */

const EVENT_WORDS: Record<string, string> = {
  armed: 'Armed',
  disarmed: 'Switched off',
  landed: 'Flock landed',
  update_sent: 'Update sent',
};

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
  const [events, notes, updates, others] = await Promise.all([
    flight ? listReturnFlightEvents(db, organizationId, flight.id) : Promise.resolve([]),
    flight ? listReturnFlightNotes(db, organizationId, flight.id) : Promise.resolve([]),
    listFlockUpdates(db, organizationId, flockId),
    listFlocks(db, organizationId),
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
    log: events.map((event) => ({
      when: event.createdAt,
      detail: [EVENT_WORDS[event.event] ?? event.event, event.detail].filter(Boolean).join(' — '),
    })),
    // K-8's preview: the stored preview line, or the first member's own words.
    preview: flight?.notePreview
      ? { subject: flight.notePreview, body: members[0]?.firstMessageBody ?? '' }
      : null,
  });

  // The arrivals bars label their own days, oldest first (the prototype's).
  const arrivals = arrivalCounts(
    members.map((member) => member.lastMessageAt),
    now,
  );
  const dayLabels = (() => {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date(now);
    return [3, 2, 1, 0].map((back) => {
      const day = new Date(today);
      day.setDate(day.getDate() - back);
      return `${names[day.getDay()]!}${back === 0 ? ', so far' : ''}`;
    });
  })();

  const otherFlocks = others
    .filter((row) => row.flock.id !== flockId && row.flock.status === 'in_the_air')
    .slice(0, 4);

  return (
    <main className="fl-page">
      <header className="fl-detail-head">
        <div className="fl-detail-words">
          <nav aria-label="Breadcrumb" className="fl-crumb">
            <Link href="/flocks">Flocks</Link> / {flock.title}
          </nav>
          <h1 className="pg-t-page">{flock.title}</h1>
          <div className="fl-chips">
            <Chip tone="neutral">
              Started {new Date(flock.createdAt).toLocaleDateString('en-US', { weekday: 'long' })}
            </Chip>
            <Chip tone="neutral">{teamsChipLabel(members.map((member) => member.company))}</Chip>
            <Chip tone="neutral">
              {members.length} {members.length === 1 ? 'person' : 'people'}
            </Chip>
            {issue ? (
              <Chip tone={issueChipTone(issue.issueStatus)}>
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
            </div>
            <div
              role="img"
              aria-label={`Messages per day: ${dayLabels.map((label, index) => `${label.replace(', so far', '')} ${arrivals[index] ?? 0}`).join(', ')}`}
            >
              <div className="pg-bars pg-bars--150">
                {arrivals.map((count, index) => (
                  <div key={index}>
                    <span>{count}</span>
                    <i style={{ height: `${Math.min(count, 17) * 6}%` }} />
                    <span>{dayLabels[index]}</span>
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
              {members.map((member) => (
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
              <Steps steps={issueProgressSteps(issue.issueStatus)} />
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
            {flightView.preview ? (
              <div className="fl-preview">
                <p className="pg-t-label">{RETURN_FLIGHT_PREVIEW_LABEL}</p>
                <p className="fl-preview-subject">{flightView.preview.subject}</p>
                <p className="fl-preview-body">{flightView.preview.body}</p>
              </div>
            ) : null}
            {flightView.missed && flightView.missed.length > 0 ? (
              <ul className="fl-plain-list">
                {flightView.missed.map((miss) => (
                  <li key={miss.name} className="fl-body">
                    {partialRetryLine(miss.name, miss.reason)}
                  </li>
                ))}
              </ul>
            ) : null}
            {flightView.missed && flightView.missed.length > 0 ? (
              <RetryMissedNotes
                flockId={flockId}
                missedCount={flightView.missed.length}
                retry={retryMissedNotesAction}
              />
            ) : null}
            {flightView.log && flightView.log.length > 0 ? (
              <div>
                <p className="pg-t-label">{RETURN_FLIGHT_LOG_LABEL}</p>
                <ul className="fl-plain-list">
                  {flightView.log.map((entry, index) => (
                    <li key={index} className="fl-body">
                      {new Date(entry.when).toLocaleDateString('en-US', { weekday: 'short' })} —{' '}
                      {entry.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
          <Card>
            <h2 className="pg-t-heading">{SAID_SO_FAR_HEADING}</h2>
            {updates.length === 0 ? (
              <p className="fl-body">{SAID_SO_FAR_EMPTY}</p>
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
