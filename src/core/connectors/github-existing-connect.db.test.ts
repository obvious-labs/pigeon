import { and, eq } from 'drizzle-orm';
import { generateKeyPairSync } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { completeGithubExistingConnect, startGithubExistingConnect } from './connect';
import { readConnectorAccessToken } from './credentials';
import { isEncryptedCredential } from './crypto';
import { verifySignedState } from '@/integrations/signed-state';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

/**
 * The already-installed dead end (GH-2, todo_ziCJWgKI, Dec 10): the build
 * owner's organization already has the Pigeon GitHub app installed, so
 * GitHub's install page offers only a stateless Configure link and the
 * connect can never complete through installations/new. The way out is a
 * plain user-authorization trip (/login/oauth/authorize with Pigeon's
 * signed state) whose callback picks the installation from
 * GET /user/installations — the same proof the install trip already uses.
 * Everything runs offline; the signed state is real, GitHub goes through an
 * injected fetch.
 */

const SECRET = 'test-secret';
const APP_URL = 'https://app.example';
const INSTALLATION_ID = '12345';

// The token mint signs the app JWT RS256, so the test needs a real PEM —
// generated here, no secret material.
const { privateKey: TEST_PEM } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const EXISTING_ENV = {
  betterAuthSecret: SECRET,
  appUrl: APP_URL,
  githubAppId: 'app-id',
  githubPrivateKey: TEST_PEM,
  githubAppClientId: 'client-id',
  githubAppClientSecret: 'client-secret',
} as Pick<
  Env,
  | 'betterAuthSecret'
  | 'appUrl'
  | 'githubAppId'
  | 'githubPrivateKey'
  | 'githubAppClientId'
  | 'githubAppClientSecret'
>;

function githubFetch(options: {
  /** The installations GET /user/installations lists, with account logins. */
  userInstallations: Array<{ id: number; login?: string }>;
  /** When false, GitHub rejects the user code the callback presents. */
  exchangeOk?: boolean;
}): typeof fetch {
  return (async (url: RequestInfo | URL) => {
    if (String(url) === 'https://github.com/login/oauth/access_token') {
      if (options.exchangeOk === false) {
        return Response.json({
          error: 'bad_verification_code',
          error_description: 'The code is not valid.',
        });
      }
      return Response.json({ access_token: 'user-token' });
    }
    const path = String(url).replace('https://api.github.com', '');
    if (path === '/user/installations') {
      return Response.json({
        installations: options.userInstallations.map((installation) => ({
          id: installation.id,
          account: installation.login ? { login: installation.login } : undefined,
        })),
      });
    }
    if (/^\/app\/installations\/[^/]+\/access_tokens$/.test(path)) {
      return Response.json({ token: 'installation-token', expires_at: '2026-12-09T00:00:00Z' });
    }
    return Response.json({ message: 'unexpected call' }, { status: 404 });
  }) as typeof fetch;
}

async function connectorRow(db: TestDb, organizationId: string) {
  const rows = await db.db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'github')))
    .limit(1);
  return rows[0] ?? null;
}

describe('the GitHub already-installed connect flow (GH-2)', () => {
  let db: TestDb;
  let organizationId: string;
  let userId: string;

  beforeAll(async () => {
    db = await testDb();
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const member = await db.db.insert(user).values(buildUser()).returning();
    organizationId = org[0]!.id;
    userId = member[0]!.id;
  });

  beforeEach(async () => {
    // The happy-path test leaves the connected row; every later test's
    // "no row is written" assertion needs it gone.
    await db.db.delete(connector).where(eq(connector.kind, 'github'));
  });

  it('binds a signed, workspace-bound state into the user-authorization URL', () => {
    const start = startGithubExistingConnect(EXISTING_ENV, organizationId, 'nonce-1');
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const url = new URL(start.url);
    expect(url.origin).toBe('https://github.com');
    expect(url.pathname).toBe('/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-id');
    expect(url.searchParams.get('redirect_uri')).toBe(`${APP_URL}/api/connectors/github/callback`);
    const state = url.searchParams.get('state') ?? '';
    const verified = verifySignedState(state, SECRET);
    expect(verified.organizationId).toBe(organizationId);
  });

  it('refuses the existing-installation start without the OAuth client configured', () => {
    const start = startGithubExistingConnect(
      { betterAuthSecret: SECRET, appUrl: APP_URL } as Pick<Env, 'betterAuthSecret' | 'appUrl'>,
      organizationId,
    );
    expect(start.mode).toBe('unconfigured');
    if (start.mode === 'unconfigured') {
      expect(start.reason.length).toBeGreaterThan(0);
    }
  });

  it('connects the one installation the authorized user can access', async () => {
    const start = startGithubExistingConnect(EXISTING_ENV, organizationId, 'nonce-2');
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const state = new URL(start.url).searchParams.get('state')!;
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state,
      code: 'the-code',
      connectedById: userId,
      fetchImpl: githubFetch({ userInstallations: [{ id: 12345, login: 'obvious-labs' }] }),
    });
    expect(result).toEqual({ ok: true });
    const row = await connectorRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain(INSTALLATION_ID);
    expect(await readConnectorAccessToken(db.db, { organizationId, kind: 'github' })).toBe(
      INSTALLATION_ID,
    );
    // GH-1: the row records the account GitHub actually named, not a guess.
    expect(row?.externalAccount).toBe('obvious-labs');
  });

  it('says no usable installation when the authorized user can reach none', async () => {
    const start = startGithubExistingConnect(EXISTING_ENV, organizationId, 'nonce-3');
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const state = new URL(start.url).searchParams.get('state')!;
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state,
      code: 'the-code',
      connectedById: userId,
      fetchImpl: githubFetch({ userInstallations: [] }),
    });
    expect(result).toEqual({
      ok: false,
      code: 'no_usable_installation',
      reason: expect.any(String),
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses to guess when the authorized user can reach several installations', async () => {
    const start = startGithubExistingConnect(EXISTING_ENV, organizationId, 'nonce-4');
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const state = new URL(start.url).searchParams.get('state')!;
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state,
      code: 'the-code',
      connectedById: userId,
      fetchImpl: githubFetch({
        userInstallations: [
          { id: 12345, login: 'obvious-labs' },
          { id: 67890, login: 'other-org' },
        ],
      }),
    });
    expect(result).toEqual({
      ok: false,
      code: 'ambiguous_installation',
      reason: expect.any(String),
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses a forged or foreign state without writing anything', async () => {
    const other = startGithubExistingConnect(EXISTING_ENV, 'another-workspace', 'nonce-5');
    if (other.mode !== 'redirect') throw new Error('expected a redirect');
    const foreignState = new URL(other.url).searchParams.get('state')!;
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state: foreignState,
      code: 'the-code',
      connectedById: userId,
      fetchImpl: githubFetch({ userInstallations: [{ id: 12345, login: 'obvious-labs' }] }),
    });
    expect(result).toEqual({
      ok: false,
      code: 'state_workspace_mismatch',
      reason: expect.any(String),
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses a trip that never authorized this user', async () => {
    const start = startGithubExistingConnect(EXISTING_ENV, organizationId, 'nonce-6');
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const state = new URL(start.url).searchParams.get('state')!;
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state,
      code: 'the-code',
      connectedById: userId,
      fetchImpl: githubFetch({ userInstallations: [], exchangeOk: false }),
    });
    expect(result).toEqual({
      ok: false,
      code: 'user_code_exchange_failed',
      reason: expect.any(String),
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses a callback hit with no proof at all', async () => {
    const result = await completeGithubExistingConnect(db.db, EXISTING_ENV, {
      organizationId,
      state: undefined,
      code: undefined,
      connectedById: userId,
      fetchImpl: githubFetch({ userInstallations: [] }),
    });
    expect(result).toEqual({ ok: false, code: 'missing_proof', reason: expect.any(String) });
  });
});
