import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import { getWorkspaceIdForUser } from '@/core/workspace';
import { getDb } from '@/db';
import { StartScreen } from '@/features/start/StartScreen';
import { signOutAction } from '../(app)/sign-out-action';
import { createFirstWorkspaceAction, deleteWorkspacelessAccountAction } from './actions';
import './start.css';

export const metadata: Metadata = { title: 'Welcome to Pigeon' };

/**
 * /start — the create-or-join screen (S-3, the account-deletion re-walk's
 * F-B): the designed state for a signed-in person who holds no workspace.
 * Two doors, one act: create the first workspace under a name the person
 * types, or follow an emailed invitation to its join page. The screen is
 * also what replaces the silent respawn after the last workspace is
 * deleted: the person decides what happens next instead of a redirect
 * inventing a workspace they never named.
 */
export default async function StartPage() {
  const session = await requireAuthSession();
  const db = getDb();
  // A person who already belongs to a workspace has no business here — a
  // stale bookmark or a back button lands them in the app instead of
  // offering a second workspace the product never meant to give.
  const workspaceId = await getWorkspaceIdForUser(db, session.user.id);
  if (workspaceId) redirect('/inbox/all');
  return (
    <StartScreen
      email={session.user.email}
      create={createFirstWorkspaceAction}
      signOut={signOutAction}
      deleteAccount={{ run: deleteWorkspacelessAccountAction }}
    />
  );
}
