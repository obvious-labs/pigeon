/**
 * The browser-side auth client: the only place a client component talks to
 * Better Auth. Points at /api/auth by default, same origin, no secrets.
 */
import { createAuthClient } from 'better-auth/react';
import { magicLinkClient, twoFactorClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  plugins: [magicLinkClient(), twoFactorClient()],
});
