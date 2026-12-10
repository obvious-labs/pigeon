/**
 * The signed-in shell's live counts (W-13, W-63): every number the sidebar
 * and the phone frame draw, computed from the workspace's own rows. A fresh
 * workspace reads zeros everywhere; the shell's static demo numbers exist
 * only for previews that pass no counts at all.
 */
import { getInboxSidebar } from '@/core/conversations/queue';
import { amiMayDraft, effectiveAutonomy } from '@/core/ami/autonomy';
import { countActiveAmiDrafts, countAmiSentSince } from '@/data-access/inbox';
import { amiStatsAnchorDay, getLatestAmiWorkAt, getOrganizationRow } from '@/data-access/ami';
import { countFlocksInAir } from '@/data-access/flocks';
import { countConnectors } from '@/data-access/setup';
import { countWorkspaceConversations } from '@/core/conversations/queue';
import { isDeployedEnv } from '@/integrations/modes';
import { getEnv } from '@/env';
import type { AnyDb } from '@/data-access/types';

export interface ShellCounts {
  /** Open conversations in the whole workspace (the Inbox view's count). */
  inboxOpen: number;
  // Kept field-for-field with the shell's ShellSidebarCounts (ui imports no
  // other layer, so core cannot borrow the type): the per-hole Ami
  // permission feeds the sidebar's paused status (T5 anomaly a).
  holes: { id: string; name: string; slug: string; open: number; amiMayDraft: boolean }[];
  flocksInAir: number;
  amiDrafts: number;
  connectorsConnected: number;
  connectorsTotal: number;
  /** Replies Ami sent by itself during `now`'s UTC day (the status line). */
  amiAnsweredToday: number;
  /** Whether "Pause Ami" is on (W-43): every screen shows "Ami is paused". */
  amiPaused: boolean;
  /** Day one (woc_empty1, woc_empty2): no conversation has ever existed. */
  firstDay: boolean;
}

/**
 * One round of the shell's counts for a workspace, composed from the
 * domain queries so every number is scoped by construction (W-63).
 */
export async function getShellCounts(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<ShellCounts> {
  const [sidebar, flocksInAir, amiDrafts, connectors, latestWork, orgRow, heldConversations] =
    await Promise.all([
      getInboxSidebar(db, organizationId),
      countFlocksInAir(db, organizationId),
      countActiveAmiDrafts(db, organizationId),
      countConnectors(db, organizationId, isDeployedEnv(getEnv().appEnv)),
      getLatestAmiWorkAt(db, organizationId),
      getOrganizationRow(db, organizationId),
      countWorkspaceConversations(db, organizationId),
    ]);
  // The sidebar's "answered alone today" counts the same anchored day the
  // Ami page's stats describe — one source of truth, so the chip and the
  // page can never disagree (fidelity row 7).
  const anchorDay = amiStatsAnchorDay(latestWork, now);
  const amiAnsweredToday = await countAmiSentSince(db, organizationId, anchorDay);
  return {
    inboxOpen: sidebar.inboxOpen,
    holes: sidebar.pigeonholes.map((hole) => ({
      id: hole.id,
      name: hole.name,
      slug: hole.nameKey,
      open: hole.open,
      // The sidebar's Ami status derives from the same autonomy row the
      // conversation page reads — one source of truth (anomaly a, T5) —
      // resolved by identity, so a legacy stored level on a reserved hole
      // cannot show it as working (the Dec 10 production finding on #247).
      amiMayDraft: amiMayDraft(effectiveAutonomy(hole.nameKey, hole.autonomy)),
    })),
    flocksInAir,
    amiDrafts,
    connectorsConnected: connectors.connected,
    connectorsTotal: connectors.total,
    amiAnsweredToday,
    amiPaused: orgRow?.amiPausedAt != null,
    firstDay: heldConversations === 0,
  };
}
