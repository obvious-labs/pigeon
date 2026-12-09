import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireWorkspaceContext } from '@/auth/workspace';
import { getOrganization } from '@/data-access/workspace';
import { WorkspaceSettingsScreen } from '@/features/settings/WorkspaceSettingsScreen';
import { renameWorkspaceAction } from '../pigeonhole-settings/actions';

export const metadata: Metadata = { title: 'Rename workspace · Pigeon' };

/**
 * The workspace settings page (fidelity sweep row 2): the tune prototype's
 * rename-workspace state, wired to the same rename action the account menu
 * uses (W-49) — one organization row, renamed once, shown everywhere.
 */
export default async function SettingsPage() {
  const { db, organizationId } = await requireWorkspaceContext();
  const organization = await getOrganization(db, organizationId);
  if (!organization) {
    redirect('/onboarding');
  }
  return <WorkspaceSettingsScreen currentName={organization.name} rename={renameWorkspaceAction} />;
}
