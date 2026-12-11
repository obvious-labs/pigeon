'use server';

import { headers } from 'next/headers';

import { getAuth } from '@/auth';
import { readAuthSession } from '@/auth/session';
import { recordSignOutEvent } from '@/core/security/record';
import { getDb } from '@/db';

/**
 * Destroys the signed-in session server-side (W-11). The shells receive this
 * as an `onSignOut` callback — the ui layer imports none of the layers, so
 * the auth call lives here at the app edge and the client navigates after it
 * resolves. A full reload to /sign-in afterwards keeps the back button from
 * resurrecting the inbox from cached client state.
 *
 * ActionResult exemption (written down): the action takes no
 * input to parse and hands back no outcome to draw — the client navigates
 * to /sign-in after it resolves. There is nothing for an envelope to
 * carry.
 *
 * The security log's sign-out line (issue #331): the session is read before
 * Better Auth destroys it, and the event is written inline after the
 * sign-out resolves, so a failure surfaces instead of vanishing. Better
 * Auth owns the session delete's transaction, so the event cannot share
 * it; the awaited write in the same request is the strongest guarantee the
 * edge can give.
 */
export async function signOutAction(): Promise<void> {
  const session = await readAuthSession();
  await getAuth().api.signOut({ headers: await headers() });
  if (session) {
    await recordSignOutEvent(getDb(), session.user.id);
  }
}
