/**
 * The Better Auth instance (decision 0003): single-use emailed sign-in links
 * valid 15 minutes (W-1, W-2), Google asking only for name and email (W-4),
 * and Drizzle over the schema from PR #7. The factory takes its database
 * handle, email connector and credentials as arguments so the db tests build
 * the same wiring against PGlite and the emulated connector; getAuth() is the
 * lazily-created production instance, never constructed at import (next build
 * runs before any secret exists).
 */
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins/magic-link';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { nextCookies } from 'better-auth/next-js';

import { passwordlessTwoFactorEnforce } from './two-factor-enforce';
import { requiredSignInMethodEnforce } from './required-method-enforce';
import { eq } from 'drizzle-orm';

import { SignInEmail, pigeonSender } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { getEnv, type Env } from '@/env';
import { getDb } from '@/db';
import { personDisplayName } from '@/core/shared/names';
import { recordSignInEvent } from '@/core/security/record';
import type { AnyDb } from '@/data-access/types';
import * as schema from '@/db/schema';
import { createEmailConnector, type EmailConnector } from '@/integrations/email';
import { resolveAdapterMode } from '@/integrations/modes';

/** The magic-link lifetime: 15 minutes, per W-2 and the emails prototype. */
export const SIGN_IN_LINK_TTL_SECONDS = 15 * 60;

/**
 * The session lifetimes (S-SESSION, decision 0021), pinned explicitly so a
 * Better Auth default change can never move them silently: a session lives
 * 7 days, sliding — each day of use pushes the expiry out (updateAge 24h) —
 * and the session is always read from the database (no cookieCache, so a
 * revoked session stops working on the very next request).
 */
export const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 7;
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60 * 24;

/**
 * The product's own domains. Production serves trypigeon.app (the Google
 * redirect and every email link point here), while a Vercel production
 * deployment derives its appUrl from VERCEL_URL — the *.vercel.app domain —
 * so the request origin does not match baseURL and Better Auth refuses the
 * request with "Invalid origin". Trusting the canonical origin explicitly
 * keeps the deploy valid whichever way appUrl resolves.
 *
 * One canonical origin only (S-6, decision 0021): www is redirected to the
 * apex at the edge (the vercel.json redirects rule rendered from
 * scripts/vercel/config.ts), so the OAuth state cookie and callback always
 * share a single host.
 */
const PRODUCTION_ORIGINS = ['https://trypigeon.app'] as const;

/**
 * The one trusted-origin list (decision 0021): the deploy's derived appUrl,
 * the canonical production origin in production, and — in every environment
 * — the BETTER_AUTH_TRUSTED_ORIGINS env override (parsed in src/env.ts) for
 * hosts a deployment serves but code cannot name. Hosts the app no longer
 * serves belong on neither half: mail.trypigeon.app was removed as a Vercel
 * domain (Dec 10), so it is deliberately not trusted here, and its requests
 * fail closed with Better Auth's INVALID_ORIGIN.
 */
export function trustedOriginsFor(
  env: Pick<Env, 'appEnv' | 'appUrl' | 'authTrustedOrigins'>,
): string[] {
  const coded = env.appEnv === 'production' ? [env.appUrl, ...PRODUCTION_ORIGINS] : [env.appUrl];
  return [...new Set([...coded, ...env.authTrustedOrigins])];
}

export interface AuthWiring {
  // AnyDb: the deployed wiring passes the postgres-js handle, the auth tests
  // pass PGlite's — Better Auth's drizzle adapter speaks both (see AnyDb).
  db: AnyDb;
  email: EmailConnector;
  baseUrl: string;
  secret: string;
  google?: { clientId: string; clientSecret: string };
  trustedOrigins?: string[];
}

/**
 * The workspace whose name the sign-in email greets, resolved through the
 * address the link is for: user → member → organization. Undefined when the
 * address has no account yet (first-run sign-up) or belongs to no workspace
 * — the email's footer then names no team.
 */
async function workspaceNameForEmail(db: AnyDb, email: string): Promise<string | undefined> {
  const rows = await db
    .select({ name: schema.organization.name })
    .from(schema.user)
    .innerJoin(schema.member, eq(schema.member.userId, schema.user.id))
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .where(eq(schema.user.email, email))
    .limit(1);
  return rows[0]?.name;
}

const STRIPPED_ACCOUNT_TOKENS = {
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
} as const;

export function createAuth(wiring: AuthWiring) {
  // satisfies, not an annotation: the annotation erases the plugins'
  // literal types, and with them the typed api surface (the two-factor
  // endpoints) that server actions read (issue #330).
  const options = {
    appName: 'Pigeon',
    baseURL: wiring.baseUrl,
    secret: wiring.secret,
    trustedOrigins: wiring.trustedOrigins,
    database: drizzleAdapter(wiring.db, { provider: 'pg', schema }),
    account: {
      // Google sign-in only proves identity (W-4); never refresh or persist
      // provider tokens on subsequent sign-ins.
      updateAccountOnSignIn: false,
    },
    session: {
      expiresIn: SESSION_LIFETIME_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      // Sessions are read from the database on every request: no cookie
      // cache, so sign-out and revocation take effect immediately.
      cookieCache: { enabled: false },
    },
    databaseHooks: {
      account: {
        create: {
          // Sign-in only needs the provider identity link; strip OAuth and ID
          // tokens before any account row is persisted.
          before: async (account: Record<string, unknown>) => ({
            data: { ...account, ...STRIPPED_ACCOUNT_TOKENS },
          }),
        },
        update: {
          before: async (account: Record<string, unknown>) => ({
            data: { ...account, ...STRIPPED_ACCOUNT_TOKENS },
          }),
        },
      },
      user: {
        create: {
          // Magic-link verify creates users with `name: name || ""` when the
          // sign-in request carries no name — and the client sends none. The
          // blank then spreads everywhere the person is drawn: the invitation
          // email's subject and body (W-79), the join page, the member card
          // (W-60) and the account menu. Fill it at the source, from the
          // address the verification link just proved.
          before: async (user: { name: unknown; email: string }) => {
            if (typeof user.name === 'string' && user.name.trim() !== '') return;
            return {
              data: { name: personDisplayName(user.name as string, user.email) },
            };
          },
        },
      },
      session: {
        create: {
          // The security log's sign-in line (issue #331): recorded on the
          // same database handle the auth instance was built with, awaited
          // inline so the event never rides a detached write. A person
          // still mid-setup has no workspace to attribute the event to,
          // and the helper records nothing for them.
          before: async (session: { userId: string }) => {
            await recordSignInEvent(wiring.db, session.userId);
          },
        },
      },
    },
    emailAndPassword: { enabled: false },
    socialProviders: wiring.google
      ? {
          google: {
            clientId: wiring.google.clientId,
            clientSecret: wiring.google.clientSecret,
            // Google's profile scope is the name; email and openid complete
            // the minimal set W-4 allows. Nothing beyond identity is asked.
            scope: ['openid', 'email', 'profile'],
          },
        }
      : {},
    plugins: [
      magicLink({
        expiresIn: SIGN_IN_LINK_TTL_SECONDS,
        storeToken: 'hashed',
        sendMagicLink: async ({ email, url }) => {
          const workspaceName = await workspaceNameForEmail(wiring.db, email);
          const rendered = await renderEmail(
            SignInEmail({ address: email, signInUrl: url, workspaceName }),
          );
          const result = await wiring.email.send({
            from: pigeonSender(),
            to: email,
            subject: 'Your sign-in link for Pigeon',
            html: rendered.html,
            text: rendered.text,
          });
          if (!result.ok) {
            throw new Error(`The sign-in email to ${email} was not sent`);
          }
        },
      }),
      twoFactor({
        // Nobody holds a password (emailAndPassword is off), so management
        // endpoints must accept requests without one (issue #330).
        allowPasswordless: true,
        issuer: 'Pigeon',
      }),
      // Extends the two-factor gate to the two passwordless doors the
      // plugin's own after hook does not cover (issue #330).
      passwordlessTwoFactorEnforce(),
      // Enforces the workspace's required sign-in method at both
      // magic-link doors: the send refuses before anything is mailed,
      // and a link mailed before the owner turned the requirement on
      // cannot complete the sign-in after it (issue #330).
      requiredSignInMethodEnforce({ db: wiring.db }),
      nextCookies(),
    ],
  };

  return betterAuth(options satisfies BetterAuthOptions);
}

/**
 * A sandbox/CI fallback so the instance can construct without a secret.
 * Deployed environments demand a real one at boot in src/env.ts; cookies
 * signed with this value never leave a sandbox.
 */
const DEV_ONLY_AUTH_SECRET = 'dev-only-pigeon-sandbox-secret';

function authWiringFromEnv(env: Env, db: AnyDb, email: EmailConnector): AuthWiring {
  if ((env.appEnv === 'preview' || env.appEnv === 'production') && !env.betterAuthSecret) {
    // Unreachable while the env guard holds; kept as a named check so the
    // wiring can never silently run secret-less on a deploy.
    throw new Error('BETTER_AUTH_SECRET is missing on a deployed environment');
  }
  return {
    db,
    email,
    baseUrl: env.appUrl,
    trustedOrigins: trustedOriginsFor(env),
    secret: env.betterAuthSecret ?? DEV_ONLY_AUTH_SECRET,
    google:
      env.googleClientId && env.googleClientSecret
        ? { clientId: env.googleClientId, clientSecret: env.googleClientSecret }
        : undefined,
  };
}

let instance: ReturnType<typeof createAuth> | undefined;

/** The production auth instance. Created lazily on first use; never at import. */
export function getAuth(): ReturnType<typeof createAuth> {
  const env = getEnv();
  instance ??= createAuth(
    authWiringFromEnv(env, getDb(), createEmailConnector(resolveAdapterMode(env))),
  );
  return instance;
}
