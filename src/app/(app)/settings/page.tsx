import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireWorkspaceContext } from '@/auth/workspace';
import { getOrganization, getRequiredSignInMethod } from '@/core/workspace';
import { WorkspaceSettingsScreen } from '@/features/settings/WorkspaceSettingsScreen';
import {
  renameWorkspaceAction,
  setRequiredSignInMethodAction,
  exportWorkspaceDataAction,
  deleteWorkspaceAction,
  setRetentionDaysAction,
} from '../pigeonhole-settings/actions';

export const metadata: Metadata = { title: 'Rename workspace' };

/**
 * The workspace settings page (fidelity sweep row 2): the tune prototype's
 * rename-workspace state, wired to the same rename action the account menu
 * uses (W-49) — one organization row, renamed once, shown everywhere.
 *
 * The workspace's owner additionally gets the sign-in method card
 * (issue #330): the required-method choice, wired to its owner-gated
 * action. Members see no card — the setting is not theirs — and the
 * action's own requireOwnerContext gate refuses them server-side either
 * way (decision 0031).
 */
export default async function SettingsPage() {
  const { db, organizationId, member } = await requireWorkspaceContext();
  const organization = await getOrganization(db, organizationId);
  if (!organization) {
    redirect('/onboarding');
  }
  const isOwner = member.role === 'owner';
  const requiredMethod = await getRequiredSignInMethod(db, organizationId);
  return (
    <WorkspaceSettingsScreen
      currentName={organization.name}
      rename={renameWorkspaceAction}
      signInMethod={
        isOwner
          ? {
              required: requiredMethod ?? null,
              setRequired: setRequiredSignInMethodAction,
            }
          : undefined
      }
      securityLogHref={isOwner ? '/settings/security-log' : undefined}
      exportData={isOwner ? { run: exportWorkspaceDataAction } : undefined}
      retention={
        isOwner
          ? { days: organization.retentionDays ?? null, set: setRetentionDaysAction }
          : undefined
      }
      deleteWorkspace={isOwner ? { run: deleteWorkspaceAction } : undefined}
    />
  );
}
