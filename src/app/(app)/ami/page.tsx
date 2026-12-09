import type { Metadata } from 'next';

import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
import {
  getAmiDayStats,
  getLatestPauseEntry,
  getOrganizationRow,
  listHouseRules,
  listPigeonholesWithOwners,
  listWorkspaceActivity,
} from '@/data-access/ami';
import { listConnectors } from '@/data-access/setup';
import { getDb } from '@/db';
import { AmiScreen } from '@/features/ami/AmiScreen';
import {
  activityChip,
  activityHeadline,
  activityContext,
  activityTime,
  firstReplyWords,
} from '@/features/ami/view';
import {
  addHouseRuleAction,
  pauseAmiAction,
  removeHouseRuleAction,
  resumeAmiAction,
  setAutonomyAction,
} from './actions';

export const metadata: Metadata = { title: 'Ami · Pigeon' };

/**
 * The Ami screen (T6, W-41..W-44): today's numbers, the activity log,
 * autonomy per pigeonhole, what Ami can read and do, and the house rules —
 * the tune prototype's /ami derived from the workspace's own rows. The
 * stats describe the workspace's latest active day (the seed's day), not
 * invented constants.
 */
export default async function AmiPage() {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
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

  const paused = orgRow?.amiPausedAt != null;
  const pauseActor = pauseEntry?.actorName ?? 'Someone';
  const pauseAt = pauseEntry?.entry.createdAt ? new Date(pauseEntry.entry.createdAt) : null;

  return (
    <AmiScreen
      paused={paused}
      pausedBy={pauseActor}
      pausedAt={pauseAt}
      stats={{
        answeredAlone: stats.answeredAlone,
        drafted: stats.drafted,
        handedOff: stats.handedOff,
        firstReply: firstReplyWords(stats.firstReplyMinutes),
      }}
      activity={activity.map((row) => ({
        id: row.entry.id,
        time: activityTime(new Date(row.entry.createdAt)),
        headline: activityHeadline(row),
        context: activityContext(row),
        chip: activityChip(row.entry.action, row.entry.actorType),
      }))}
      autonomy={holes
        // The reserved behaviors (Shooed's No reply, Needs a human's Never
        // Ami) are not levels the pills offer (W-45); the settings page
        // words them instead.
        .filter(({ hole }) => !['never', 'no_reply'].includes(hole.autonomy))
        .map(({ hole }) => ({
          id: hole.id,
          name: hole.name,
          level: hole.autonomy,
        }))}
      connectors={connectors.map((connector) => ({
        id: connector.id,
        name: connector.kind,
        detail: connector.externalAccount ?? connector.scopes ?? '',
      }))}
      rules={rules.map((rule) => ({ id: rule.id, text: rule.text }))}
      onPause={pauseAmiAction}
      onResume={resumeAmiAction}
      setAutonomy={setAutonomyAction}
      addRule={addHouseRuleAction}
      removeRule={removeHouseRuleAction}
    />
  );
}
