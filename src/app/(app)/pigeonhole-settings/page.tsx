import type { Metadata } from 'next';

import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
import { listMemberNames, listPigeonholesWithOwners } from '@/data-access/ami';
import { getDb } from '@/db';
import { PigeonholeSettingsScreen } from '@/features/ami/PigeonholeSettingsScreen';
import { autonomyLabel, goesToLabel, listGoesToOptions } from '@/core/ami/settings';
import { markerForSlug } from '@/ui/shell/navigation';
import { addPigeonholeAction, editPigeonholeAction } from './actions';

export const metadata: Metadata = { title: 'Pigeonholes · Pigeon' };

/**
 * The Pigeonholes settings page (T6, W-45..W-48): the tune prototype's
 * /pigeonhole-settings derived from the workspace's own rows — each hole's
 * description, destination and autonomy, the New pigeonhole dialog, and the
 * edit dialogs. The prototype's suggestion banner and "Try the sorting"
 * panel are omitted: the suggestion is not backed by workspace data and the
 * Ami adapter returns no sorting explanation to show (BUILD-NOTES: never
 * draw words the rows cannot support).
 */
export default async function PigeonholeSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const [holes, members, goesToOptions, params] = await Promise.all([
    listPigeonholesWithOwners(db, organizationId),
    listMemberNames(db, organizationId),
    listGoesToOptions(db, organizationId),
    searchParams,
  ]);

  return (
    <PigeonholeSettingsScreen
      openNew={params.new === '1'}
      holes={holes.map(({ hole, ownerName }) => ({
        id: hole.id,
        name: hole.name,
        description: hole.description,
        marker: markerForSlug(hole.nameKey),
        goesTo: goesToLabel(hole.goesTo, ownerName),
        autonomy: autonomyLabel(hole.autonomy),
        // Raw values for the edit dialog's prefill: a member id, a special
        // (ami/everyone/nobody), or null when unassigned.
        goesToValue: hole.goesTo ?? hole.ownerId ?? null,
        autonomyValue: hole.autonomy,
      }))}
      members={members}
      goesToOptions={goesToOptions}
      addPigeonhole={addPigeonholeAction}
      editPigeonhole={editPigeonholeAction}
    />
  );
}
