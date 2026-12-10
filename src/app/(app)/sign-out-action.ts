'use server';

import { headers } from 'next/headers';

import { getAuth } from '@/auth';

/**
 * Destroys the signed-in session server-side (W-11). The shells receive this
 * as an `onSignOut` callback — the ui layer imports none of the layers, so
 * the auth call lives here at the app edge and the client navigates after it
 * resolves. A full reload to /sign-in afterwards keeps the back button from
 * resurrecting the inbox from cached client state.
 *
 * ActionResult exemption (OD10-10, written down): the action takes no
 * input to parse and hands back no outcome to draw — the client navigates
 * to /sign-in after it resolves. There is nothing for an envelope to
 * carry.
 */
export async function signOutAction(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
}
