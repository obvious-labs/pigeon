import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
import { getOrganization } from '@/data-access/team';
import { getDb } from '@/db';
import { WorkspaceSettingsScreen } from '@/features/settings/WorkspaceSettingsScreen';
import { renameWorkspaceAction } from '../pigeonhole-settings/actions';

export const metadata: Metadata = { title: 'Rename workspace · Pigeon' };

/**
 * The workspace settings page (fidelity sweep row 2): the tune prototype's
 * rename-workspace state, wired to the same rename action the account menu
 * uses (W-49) — one organization row, renamed once, shown everywhere.
 */
export default async function SettingsPage() {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const organization = await getOrganization(db, organizationId);
  if (!organization) {
    redirect('/onboarding');
  }
  return <WorkspaceSettingsScreen currentName={organization.name} rename={renameWorkspaceAction} />;
}
