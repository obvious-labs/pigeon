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
import { arrivalCounts, flockCardMeta, hunchBannerLine, landedLine } from '@/features/flocks/view';
import { dismissHunchAction } from './dismiss-hunch-action';
import { makeFlockFromHunchAction } from './make-flock-action';

/**
 * The Flocks page (K-1): flocks in the air ranked by how many people each
 * problem is hurting, landed flocks below, and Ami's hunch banner on top
 * when there is one (K-2, K-3).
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
        return {
          id: row.flock.id,
          title: row.flock.title,
          memberCount: row.memberCount,
          kind,
          arrivals: arrivalCounts(
            members.map((member) => member.lastMessageAt),
            now,
          ),
          issueNumber: row.issue?.issueNumber ?? null,
          issueStatus: row.issue?.issueStatus ?? null,
          returnFlightArmed: row.returnFlight?.armed ?? false,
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

  // The banner's second line names the sample's first subject (K-2).
  const bannerHunches = await Promise.all(
    hunches.map(async (hunch) => {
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

  return (
    <main className="fl-page">
      {bannerHunches.map((hunch) => (
        <HunchBanner
          key={hunch.hunchId}
          hunchId={hunch.hunchId}
          sampleSize={hunch.sampleSize}
          line={hunch.line}
          makeFlock={makeFlockFromHunchAction}
          dismissHunch={dismissHunchAction}
        />
      ))}
      <header className="fl-head">
        <h1 className="fl-page-title">Flocks</h1>
        <p className="fl-lead">{FLOCKS_LEAD}</p>
      </header>
      <section aria-label={IN_THE_AIR_LABEL}>
        <h2 className="fl-section">{IN_THE_AIR_LABEL}</h2>
        {cards.length === 0 ? (
          <EmptyState title="No flocks in the air">
            When the same problem reaches several people, Ami suggests a flock here.
          </EmptyState>
        ) : (
          <div className="fl-stack">
            {cards.map((card) => (
              <Card key={card.id}>
                <Link href={`/flocks/${card.id}`} className="fl-card">
                  <div className="fl-card-head">
                    <h3 className="fl-card-title">{card.title}</h3>
                    <span className="fl-count">
                      {card.memberCount} {card.memberCount === 1 ? 'person' : 'people'}
                    </span>
                  </div>
                  <div className="fl-chips">
                    {card.kind ? <Chip tone="neutral">{card.kind}</Chip> : null}
                    {card.issueNumber === null ? (
                      <Chip tone="neutral">{NO_ISSUE_YET_CHIP}</Chip>
                    ) : null}
                  </div>
                  <p className="fl-card-words">{card.meta}</p>
                  <div className="fl-trend" aria-hidden="true">
                    <div className="pg-bars pg-bars--mini">
                      {card.arrivals.map((count, index) => (
                        <div key={index}>
                          <i style={{ height: `${Math.min(count, 6) * 4}px` }} />
                        </div>
                      ))}
                    </div>
                  </div>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>
      {landed.length > 0 ? (
        <section aria-label={LANDED_THIS_MONTH_LABEL} className="fl-landed">
          <h2 className="fl-section">{LANDED_THIS_MONTH_LABEL}</h2>
          <div className="fl-stack">
            {landed.map((flock) => (
              <Card key={flock.id}>
                <Link href={`/flocks/${flock.id}`} className="fl-card">
                  <div className="fl-card-head">
                    <h3 className="fl-card-title">{flock.title}</h3>
                    <span className="fl-count">
                      {flock.memberCount} {flock.memberCount === 1 ? 'person' : 'people'}
                    </span>
                  </div>
                  <p className="fl-landed-line">{flock.line}</p>
                </Link>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
