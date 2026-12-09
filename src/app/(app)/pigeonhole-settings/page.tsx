import type { Metadata } from 'next';

import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
import {
  listMemberNames,
  listPigeonholeNameKeys,
  listPigeonholesWithOwners,
} from '@/data-access/ami';
import { getDb } from '@/db';
import { PigeonholeSettingsScreen } from '@/features/ami/PigeonholeSettingsScreen';
import {
  autonomyLabel,
  builtinGoesTo,
  firstName,
  goesToLabel,
  listGoesToOptions,
} from '@/core/ami/settings';
import {
  SUGGESTION_DESCRIPTION,
  SUGGESTION_NAME,
  suggestionApplies,
  suggestionHeadline,
  suggestionLine,
} from '@/core/ami/suggest';
import { markerForSlug } from '@/ui/shell/navigation';
import {
  addPigeonholeAction,
  addSuggestedPigeonholeAction,
  editPigeonholeAction,
  trySortingAction,
} from './actions';

export const metadata: Metadata = { title: 'Pigeonholes · Pigeon' };

/**
 * The Pigeonholes settings page (T6, W-45..W-48): the tune prototype's
 * /pigeonhole-settings derived from the workspace's own rows — each hole's
 * description, destination and autonomy, the New pigeonhole dialog, the
 * edit dialogs, Ami's Partnerships suggestion, and the "Try the sorting"
 * sandbox.
 */
export default async function PigeonholeSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const [holes, members, goesToOptions, nameKeys, params] = await Promise.all([
    listPigeonholesWithOwners(db, organizationId),
    listMemberNames(db, organizationId),
    listGoesToOptions(db, organizationId),
    listPigeonholeNameKeys(db, organizationId),
    searchParams,
  ]);

  // The suggestion banner (W-47) shows while the workspace lacks the
  // Partnerships hole; the teammate it names is the Feature request owner.
  const featureRequestName = holes.find(
    (hole) => hole.hole.nameKey === 'feature-request',
  )?.ownerName;
  const suggestion = suggestionApplies(nameKeys.map((row) => row.nameKey))
    ? {
        headline: suggestionHeadline(),
        line: suggestionLine(firstName(featureRequestName ?? 'your teammate')),
        name: SUGGESTION_NAME,
        description: SUGGESTION_DESCRIPTION,
      }
    : null;

  return (
    <PigeonholeSettingsScreen
      openNew={params.new === '1'}
      holes={holes.map(({ hole, ownerName }) => {
        // A built-in hole whose goes_to was never set draws the prototype's
        // collective destination (How-to → Ami, Kind words → Everyone,
        // Shooed → Nobody, Urgent → by page); an edited hole keeps its own.
        const goesTo = hole.goesTo ?? (hole.isBuiltIn ? builtinGoesTo(hole.nameKey) : null);
        return {
          id: hole.id,
          name: hole.name,
          description: hole.description,
          marker: markerForSlug(hole.nameKey),
          goesTo: goesToLabel(goesTo, ownerName),
          autonomy: autonomyLabel(hole.autonomy),
          // Raw values for the edit dialog's prefill: a member id, a special
          // (ami/everyone/nobody), or null when unassigned.
          goesToValue: goesTo ?? hole.ownerId ?? null,
          autonomyValue: hole.autonomy,
        };
      })}
      members={members}
      goesToOptions={goesToOptions}
      suggestion={suggestion}
      addSuggestedPigeonhole={addSuggestedPigeonholeAction}
      trySorting={trySortingAction}
      addPigeonhole={addPigeonholeAction}
      editPigeonhole={editPigeonholeAction}
    />
  );
}
