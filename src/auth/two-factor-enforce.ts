/**
 * Two-step verification for passwordless sign-ins (issue #330).
 *
 * Better Auth's two-factor plugin intercepts password sign-ins only
 * (/sign-in/email, /sign-in/username, /sign-in/phone-number). Pigeon signs
 * nobody in with a password: the two doors are the magic-link verify and the
 * Google OAuth callback, and neither is covered. This plugin adds the same
 * gate to those two paths using the original plugin's own mechanics — when
 * the just-created session belongs to a person with two-step verification
 * armed, the session is deleted and a challenge is issued, exactly as the
 * plugin's after hook does for password sign-ins (same verification-record
 * shape, same signed two_factor cookie, same 10-minute window), so the
 * plugin's own verify-totp endpoint completes it unchanged.
 *
 * No trust-device shortcut: every passwordless sign-in challenges. The
 * plugin's trust-device branch only ever applied to password sign-ins,
 * which this app does not have.
 *
 * The second hook below closes the factor-off half of the same door (the
 * re-walk finding): Better Auth's /magic-link/verify returns its raw
 * session JSON when the link carries no callbackURL, and that body names
 * the session token. The verify door is a browser navigation, so it must
 * always redirect.
 */
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';
import { randomBytes } from 'node:crypto';

/** The two passwordless doors this plugin guards. */
const PASSWORDLESS_VERIFY_PATHS = new Set(['/magic-link/verify', '/callback/:id']);

/** The challenge window in seconds — the plugin's twoFactorCookieMaxAge default. */
const CHALLENGE_TTL_SECONDS = 600;

/**
 * The signed challenge cookie's name. Better Auth does not export the
 * constant; this is the two-factor plugin's own TWO_FACTOR_COOKIE_NAME, and
 * its verify-totp endpoint reads the challenge from exactly this cookie.
 */
const TWO_FACTOR_COOKIE_NAME = 'two_factor';

export function passwordlessTwoFactorEnforce(): BetterAuthPlugin {
  return {
    id: 'pigeon-two-factor-enforce',
    version: '1.0.0',
    hooks: {
      after: [
        {
          matcher(context) {
            return PASSWORDLESS_VERIFY_PATHS.has(context.path ?? '');
          },
          handler: createAuthMiddleware(async (ctx) => {
            const created = ctx.context.newSession;
            if (!created?.user.twoFactorEnabled) return;

            // The sign-in proved the first factor only. End the session it
            // created — the row and the cookie — before anything else sees it.
            deleteSessionCookie(ctx, true);
            await ctx.context.internalAdapter.deleteSession(created.session.token);
            ctx.context.setNewSession(null);

            // The challenge: a short-lived verification record naming the
            // person, its attempt counter, and the signed cookie that ties
            // the browser to them — the plugin's own record shape.
            const identifier = `2fa-${randomBytes(16).toString('base64url')}`;
            const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1_000);
            if (
              !(await ctx.context.internalAdapter.createVerificationValue({
                value: created.user.id,
                identifier,
                expiresAt,
              }))
            ) {
              throw new Error('Failed to create the two-factor challenge');
            }
            await ctx.context.internalAdapter.createVerificationValue({
              value: '0',
              identifier: `2fa-attempts-${identifier}`,
              expiresAt,
            });

            const challengeCookie = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE_NAME, {
              maxAge: CHALLENGE_TTL_SECONDS,
            });
            await ctx.setSignedCookie(
              challengeCookie.name,
              identifier,
              ctx.context.secret,
              challengeCookie.attributes,
            );

            // The verify endpoints are browser navigations (the emailed link,
            // the Google redirect), so the challenge is a redirect, not a
            // JSON body. The screen completes it via verify-totp.
            const challenge = new URL('/sign-in/two-factor', ctx.context.baseURL);
            throw ctx.redirect(challenge.toString());
          }),
        },
        {
          matcher(context) {
            return context.path === '/magic-link/verify';
          },
          handler: createAuthMiddleware(async (ctx) => {
            const created = ctx.context.newSession;
            // An armed factor belongs to the gate above; a refused verify
            // (an error or the endpoint's own redirect) is not a raw body.
            if (!created || created.user.twoFactorEnabled) return;
            const returned: unknown = (ctx.context as { returned?: unknown }).returned;
            if (
              !returned ||
              typeof returned !== 'object' ||
              isAPIError(returned) ||
              !('token' in returned)
            ) {
              return;
            }
            // The factor is off and the endpoint answered with its raw
            // session body (the no-callbackURL shape). Replace it with the
            // redirect into the app the browser navigation always was;
            // the session cookie the endpoint set rides along.
            const target = new URL(ctx.query?.callbackURL || '/', ctx.context.baseURL);
            throw ctx.redirect(target.toString());
          }),
        },
      ],
    },
  };
}
