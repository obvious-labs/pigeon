/**
 * Workspace-required sign-in method (issue #330).
 *
 * A workspace's owner can require Google sign-in for every member: a
 * lighter alternative for teams whose Google accounts already enforce a
 * second factor. The setting lives on the organization row, is written
 * only through the owner-gated action (decision 0031's one gate), and is
 * enforced server-side at both magic-link doors:
 *
 * - the send refuses before anything is stored or mailed, with a named
 *   code the sign-in screen renders as honest copy about what is
 *   required;
 * - the verify refuses a link that was already mailed before the owner
 *   turned the requirement on (same mechanics as the two-factor gate:
 *   the just-created session is destroyed and the browser is sent back
 *   to the sign-in screen).
 *
 * The Google door needs no gate here: it is the required method. A
 * person with no workspace yet resolves to no requirement, so first-run
 * sign-up keeps working.
 */
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';
import { desc, eq } from 'drizzle-orm';

import { member, signInPolicy, user } from '@/db/schema';
import type { AnyDb } from '@/data-access/types';

/** The sign-in screen's refusal code, named so the copy can be honest. */
export const SIGN_IN_METHOD_REQUIRED_CODE = 'SIGN_IN_METHOD_REQUIRED';

/** The one enforceable requirement (issue #330): members sign in with Google. */
export type RequiredSignInMethod = 'google';

/**
 * The requirement a sign-in for this address hits, honoring the scoping
 * rule: newest membership wins, so a person in two workspaces is judged
 * by the one whose invite they accepted last. Undefined when the address
 * has no account, belongs to no workspace, or the workspace holds no
 * policy row — a first-run sign-up, which no requirement can name.
 */
export async function requiredSignInMethodForEmail(
  db: AnyDb,
  email: string,
): Promise<RequiredSignInMethod | undefined> {
  const rows = await db
    .select({ method: signInPolicy.method })
    .from(user)
    .innerJoin(member, eq(member.userId, user.id))
    .innerJoin(signInPolicy, eq(signInPolicy.organizationId, member.organizationId))
    .where(eq(user.email, email))
    .orderBy(desc(member.createdAt))
    .limit(1);
  return rows[0]?.method === 'google' ? 'google' : undefined;
}

/** The same question by user id, for the verify door's fresh session. */
export async function requiredSignInMethodForUser(
  db: AnyDb,
  userId: string,
): Promise<RequiredSignInMethod | undefined> {
  const rows = await db
    .select({ method: signInPolicy.method })
    .from(member)
    .innerJoin(signInPolicy, eq(signInPolicy.organizationId, member.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(desc(member.createdAt))
    .limit(1);
  return rows[0]?.method === 'google' ? 'google' : undefined;
}

export function requiredSignInMethodEnforce({ db }: { db: AnyDb }): BetterAuthPlugin {
  return {
    id: 'pigeon-required-sign-in-method',
    version: '1.0.0',
    hooks: {
      before: [
        {
          matcher(context) {
            return context.path === '/sign-in/magic-link';
          },
          handler: createAuthMiddleware(async (ctx) => {
            const email = (ctx.body as { email?: string } | undefined)?.email;
            if (!email) return;
            if ((await requiredSignInMethodForEmail(db, email)) === 'google') {
              // 403 with a named code: the sign-in screen renders the
              // honest sentence and keeps the Google button prominent.
              throw new APIError('FORBIDDEN', {
                message: 'This workspace requires signing in with Google.',
                code: SIGN_IN_METHOD_REQUIRED_CODE,
              });
            }
          }),
        },
      ],
      after: [
        {
          matcher(context) {
            return context.path === '/magic-link/verify';
          },
          handler: createAuthMiddleware(async (ctx) => {
            const created = ctx.context.newSession;
            if (!created) return;
            if ((await requiredSignInMethodForUser(db, created.user.id)) !== 'google') return;

            // A link mailed before the owner turned the requirement on
            // proved the mailbox, not the required method: end the
            // session it created before anything else sees it.
            deleteSessionCookie(ctx, true);
            await ctx.context.internalAdapter.deleteSession(created.session.token);
            ctx.context.setNewSession(null);
            const back = new URL('/sign-in', ctx.context.baseURL);
            back.searchParams.set('error', SIGN_IN_METHOD_REQUIRED_CODE);
            throw ctx.redirect(back.toString());
          }),
        },
      ],
    },
  };
}
