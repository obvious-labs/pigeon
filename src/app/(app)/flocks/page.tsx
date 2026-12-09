import Link from 'next/link';

import { Card } from '../../../../design/system/components/Card';
import { Chip } from '../../../../design/system/components/Chip';
import { EmptyState } from '../../../../design/system/components/EmptyState';
import { requireAuthSession } from '@/auth/session';
import {
  IN_THE_AIR_LABEL,
  LANDED_THIS_MONTH_LABEL,
  FLOCKS_LEAD,
  NO_ISSUE_YET_CHIP,
  OPEN_FLOCK_LABEL,
  openFlockAria,
  trendAria,
  issueStatusLabel,
} from '@/core/flocks/copy';
import { resolveWorkspaceId } from '@/core/workspace';
import {
  listFlocks,
  listFlockMembers,
  listOpenHunches,
  getPigeonholeName,
  listConversationSubjects,
  listReturnFlightNotes,
} from '@/data-access/flocks';
import { getDb } from '@/db';
import { HunchBanner } from '@/features/flocks/HunchBanner';
import {
  arrivalCounts,
  flockCardMeta,
  hunchBannerLine,
  landedLine,
  miniBarHeights,
  sinceChipWord,
  trendWord,
} from '@/features/flocks/view';
import { dismissHunchAction } from './dismiss-hunch-action';
import { makeFlockFromHunchAction } from './make-flock-action';

/**
 * The Flocks page (K-1): the title, Ami's single hunch banner below it
 * (K-2, K-3), flocks in the air ranked by how many people each problem is
 * hurting, and landed flocks below. The prototype draws one banner at a
 * time (flock.html's states); several open hunches surface through this
 * one banner in turn, the newest first.
 */

export default async function FlocksPage() {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    return (
      <main className="fl-page">
        <h1 className="fl-page-title">Flocks</h1>
        <EmptyState title="No workspace">Join a workspace to see its flocks.</EmptyState>
      </main>
    );
  }

  const now = new Date();
  const [rows, hunches] = await Promise.all([
    listFlocks(db, organizationId),
    listOpenHunches(db, organizationId),
  ]);

  // The cards' trend bars and kind chips come from the members.
  const cards = await Promise.all(
    rows
      .filter((row) => row.flock.status === 'in_the_air')
      .map(async (row) => {
        const members = await listFlockMembers(db, organizationId, row.flock.id);
        const kind = members[0]
          ? ((await getPigeonholeName(db, organizationId, members[0].pigeonholeId)) ?? null)
          : null;
        const arrivals = arrivalCounts(
          members.map((member) => member.lastMessageAt),
          now,
        );
        // The chip's words are decided with the number: a linked flock
        // always has a status (the column is not-null).
        const issueNumber = row.issue?.issueNumber ?? null;
        return {
          id: row.flock.id,
          title: row.flock.title,
          memberCount: row.memberCount,
          kind,
          arrivals,
          trend: trendWord(arrivals),
          issueNumber,
          issueStatus: issueNumber === null ? '' : (row.issue?.issueStatus ?? ''),
          returnFlightArmed: row.returnFlight?.armed ?? false,
          since: sinceChipWord(row.flock.createdAt, now),
          meta: flockCardMeta({
            issueNumber: row.issue?.issueNumber ?? null,
            returnFlightArmed: row.returnFlight?.armed ?? false,
            memberCount: row.memberCount,
          }),
        };
      }),
  );
  // Ranked by people hurt (K-1): the biggest flock leads.
  cards.sort((a, b) => b.memberCount - a.memberCount);

  const landed = await Promise.all(
    rows
      .filter((row) => row.flock.status === 'landed')
      .map(async (row) => {
        // The landed line's told count is the delivered notes, not members.
        const notes = row.returnFlight
          ? await listReturnFlightNotes(db, organizationId, row.returnFlight.id)
          : [];
        return {
          id: row.flock.id,
          title: row.flock.title,
          memberCount: row.memberCount,
          landedAt: row.flock.landedAt ?? row.flock.createdAt,
          line: landedLine({
            memberCount: row.memberCount,
            landedAt: row.flock.landedAt ?? row.flock.createdAt,
            told: notes.filter((note) => note.delivered).length,
            now,
          }),
        };
      }),
  );

  // One banner (K-2): the newest open hunch shows; the rest surface here
  // when it is made into a flock or dismissed. The prototype's flocks-list
  // state draws the banner below the title, and that order governs.
  const hunch = hunches[0];
  const banner = hunch
    ? await (async () => {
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
      })()
    : null;

  return (
    <main className="fl-page">
      <header className="fl-head">
        <h1 className="pg-t-page">Flocks</h1>
        <p className="fl-lead">{FLOCKS_LEAD}</p>
      </header>
      {banner ? (
        <HunchBanner
          key={banner.hunchId}
          hunchId={banner.hunchId}
          sampleSize={banner.sampleSize}
          line={banner.line}
          makeFlock={makeFlockFromHunchAction}
          dismissHunch={dismissHunchAction}
        />
      ) : null}
      <section className="fl-section" aria-label={IN_THE_AIR_LABEL}>
        <h2 className="fl-label">{IN_THE_AIR_LABEL}</h2>
        {cards.length === 0 ? (
          <EmptyState title="No flocks in the air">
            When the same problem reaches several people, Ami suggests a flock here.
          </EmptyState>
        ) : (
          <div className="fl-stack">
            {cards.map((card) => (
              <Card key={card.id}>
                <div className="fl-card">
                  <span className="fl-count">{card.memberCount}</span>
                  <div className="fl-card-words">
                    <h3 className="fl-card-title">
                      <Link href={`/flocks/${card.id}`} className="pg-link">
                        {card.title}
                      </Link>
                    </h3>
                    <div className="fl-chips">
                      {card.kind ? <Chip tone="neutral">{card.kind}</Chip> : null}
                      <Chip tone="neutral">Since {card.since}</Chip>
                      {card.issueNumber === null ? (
                        <Chip tone="neutral">{NO_ISSUE_YET_CHIP}</Chip>
                      ) : (
                        <Chip tone={card.issueStatus === 'in_review' ? 'solid' : 'violet'}>
                          {issueStatusLabel(card.issueStatus)}
                        </Chip>
                      )}
                    </div>
                    <p className="pg-t-meta">{card.meta}</p>
                  </div>
                  <div className="fl-trend">
                    <div role="img" aria-label={trendAria(card.trend)}>
                      <div className="pg-bars pg-bars--mini">
                        {miniBarHeights(card.arrivals).map((height, index) => (
                          <div key={index}>
                            <i style={{ height: `${height}%` }} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/flocks/${card.id}`}
                    className="pg-btn pg-btn--secondary pg-btn--sm"
                    aria-label={openFlockAria(card.title)}
                  >
                    {OPEN_FLOCK_LABEL}
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
      {landed.length > 0 ? (
        <section className="fl-section" aria-label={LANDED_THIS_MONTH_LABEL}>
          <h2 className="fl-label">{LANDED_THIS_MONTH_LABEL}</h2>
          <ul className="fl-landed">
            {landed.map((flock) => (
              <li key={flock.id}>
                <Link href={`/flocks/${flock.id}`} className="fl-landed-title pg-link">
                  {flock.title}
                </Link>
                <span className="fl-landed-line">{flock.line}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
