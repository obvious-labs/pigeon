import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  getAmiDayStats,
  getLatestPauseEntry,
  getOrganizationRow,
  listHouseRules,
  listPigeonholesWithOwners,
  listWorkspaceActivity,
  nextActivityCursor,
} from '@/core/ami/data';
import { listConnectors } from '@/core/setup/data';
import { AmiScreen } from '@/features/ami/AmiScreen';
import { firstReplyWords, toActivityView } from '@/features/ami/view';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { capabilityRows } from '@/core/ami/copy';
import { isReservedHole } from '@/core/ami/autonomy';
import {
  addHouseRuleAction,
  loadOlderActivityAction,
  pauseAmiAction,
  removeHouseRuleAction,
  resumeAmiAction,
  setAmiReadingAction,
  setAutonomyAction,
} from './actions';

export const metadata: Metadata = { title: 'Ami' };

/**
 * The Ami screen (T6, W-41..W-44): today's numbers, the activity log,
 * autonomy per pigeonhole, what Ami can read and do, and the house rules —
 * the tune prototype's /ami derived from the workspace's own rows. The
 * stats describe the workspace's latest active day (the seed's day), not
 * invented constants.
 */
export default async function AmiPage() {
  const { db, organizationId } = await requireWorkspaceContext();
  // TZ-1: every clock on the page — the log rows, the on-duty line, the
  // paused-at stamp — reads the same zone the inbox pages do (the viewer's
  // header, falling back to UTC on localhost), never the server's runtime.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const now = new Date();
  const [stats, activity, rules, holes, connectors, orgRow, pauseEntry] = await Promise.all([
    getAmiDayStats(db, organizationId, now),
    listWorkspaceActivity(db, organizationId),
    listHouseRules(db, organizationId),
    listPigeonholesWithOwners(db, organizationId),
    listConnectors(db, organizationId),
    getOrganizationRow(db, organizationId),
    getLatestPauseEntry(db, organizationId),
  ]);
  // CK-4: the log splits by who acted (in the feed, so older pages split
  // too) — a person's own steps never read as Ami's work under "What Ami
  // did".

  const paused = orgRow?.amiPausedAt != null;
  const pauseActor = pauseEntry?.actorName ?? 'Someone';
  const pauseAt = pauseEntry?.entry.createdAt ? new Date(pauseEntry.entry.createdAt) : null;

  return (
    <AmiScreen
      timeZone={timeZone}
      paused={paused}
      pausedBy={pauseActor}
      pausedAt={pauseAt}
      // The on-duty line's real release moment (the leash, W-9/W-10): the
      // header words it in the workspace's zone (TZ-1), never a hardcoded
      // prototype clock.
      onDutySince={orgRow?.setupFinishedAt ?? null}
      stats={{
        answeredAlone: stats.answeredAlone,
        drafted: stats.drafted,
        handedOff: stats.handedOff,
        firstReply: firstReplyWords(stats.firstReplyMinutes),
        firstDay: stats.firstDay,
      }}
      // TZ-1 residue: the zone rides in explicitly, like the inbox pages
      // pass theirs — a call without it lands in the mapper's UTC default.
      activity={activity.map((row) => toActivityView(row, timeZone))}
      // The Show older control's cursor: null when the
      // first page already holds the whole log.
      activityCursor={nextActivityCursor(activity.map((row) => row.entry))}
      loadOlderActivity={loadOlderActivityAction}
      autonomy={holes
        // The reserved behaviors (Shooed's No reply, Needs a human's Never
        // Ami) are not levels the pills offer (W-45); the settings page
        // words them instead. The slug decides reservedness, not the
        // stored level — a pre-guard workspace's Draft only on a reserved
        // hole must not bring the pills back (the Dec 10 production
        // finding on #247).
        .filter(({ hole }) => !isReservedHole(hole.nameKey))
        .map(({ hole }) => ({
          id: hole.id,
          name: hole.name,
          nameKey: hole.nameKey,
          level: hole.autonomy,
        }))}
      connectors={capabilityRows(connectors)}
      rules={rules.map((rule) => ({ id: rule.id, text: rule.text }))}
      // The workspace's what-Ami-reads choice (issue #333): the stored
      // value is the domain's closed set; anything else a legacy or
      // hand-written row carries falls back to the default.
      reading={orgRow?.amiReading === 'full' ? 'full' : 'redact'}
      onPause={pauseAmiAction}
      onResume={resumeAmiAction}
      setAutonomy={setAutonomyAction}
      setReading={setAmiReadingAction}
      addRule={addHouseRuleAction}
      removeRule={removeHouseRuleAction}
    />
  );
}
