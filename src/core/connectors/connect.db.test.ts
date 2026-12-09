import { and, eq } from 'drizzle-orm';
import { generateKeyPairSync } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

import { completeGithubConnect, startGithubConnect } from './connect';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import type { Env } from '@/env';

/**
 * The GitHub connect flow's ownership proof (red team audit finding 3,
 * 2026-12-09): a callback that names an installation id but carries no
 * user-authorization proof is refused, a state minted in another workspace
 * is refused, and a trip that GitHub itself authorizes still connects.
 * Everything runs offline — the signed state is real, the GitHub calls go
 * through an injected fetch.
 */

const SECRET = 'test-secret';
const INSTALLATION_ID = '12345';

// The token mint signs the app JWT RS256, so the test needs a real PEM —
// generated here, no secret material.
const { privateKey: TEST_PEM } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const GITHUB_ENV = {
  betterAuthSecret: SECRET,
  githubAppId: 'app-id',
  githubPrivateKey: TEST_PEM,
  githubAppClientId: 'client-id',
  githubAppClientSecret: 'client-secret',
} as Pick<
  Env,
  | 'betterAuthSecret'
  | 'githubAppId'
  | 'githubPrivateKey'
  | 'githubAppClientId'
  | 'githubAppClientSecret'
>;

function githubFetch(options: {
  userInstallations: number[];
  /** When false, GitHub rejects the user code the callback presents. */
  exchangeOk?: boolean;
}): typeof fetch {
  return (async (url: RequestInfo | URL) => {
    // The exchange lives on github.com's web-application-flow endpoint; the
    // api.github.com routes are the installation-token mint and the
    // /user/installations ownership check.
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
        installations: options.userInstallations.map((id) => ({ id })),
      });
    }
    if (path === `/app/installations/${INSTALLATION_ID}/access_tokens`) {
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

describe('the GitHub connect flow (finding 3: installation ownership)', () => {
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

  it('binds a signed, workspace-bound state into the install URL', () => {
    const start = startGithubConnect(
      { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
      organizationId,
      'nonce-1',
    );
    if (start.mode !== 'redirect') throw new Error('expected a redirect');
    const url = new URL(start.url);
    expect(url.pathname).toBe('/apps/pigeon-app/installations/new');
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('refuses a valid-looking installation_id with no user-authorization proof', async () => {
    // The audit's attack: hit the callback with another customer's
    // installation id and no proof the user ever authorized it. Both a
    // missing state and a valid state without a code are refused, and no
    // connector row is written.
    const state = startGithubConnect(
      { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
      organizationId,
      'nonce-1',
    );
    const proofless = await completeGithubConnect(db.db, GITHUB_ENV, {
      organizationId,
      installationId: INSTALLATION_ID,
      connectedById: userId,
      state: undefined,
      code: 'some-code',
      fetchImpl: githubFetch({ userInstallations: [] }),
    });
    expect(proofless).toEqual({
      ok: false,
      reason: 'GitHub did not complete the connection proof. Start the connection again.',
    });
    const unauthorized = await completeGithubConnect(db.db, GITHUB_ENV, {
      organizationId,
      installationId: INSTALLATION_ID,
      connectedById: userId,
      state:
        state.mode === 'redirect'
          ? (new URL(state.url).searchParams.get('state') ?? undefined)
          : undefined,
      code: undefined,
      fetchImpl: githubFetch({ userInstallations: [] }),
    });
    expect(unauthorized).toEqual({
      ok: false,
      reason: 'GitHub did not complete the connection proof. Start the connection again.',
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses a state that was minted in another workspace', async () => {
    const otherState = startGithubConnect(
      { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
      'org_someone-else',
      'nonce-1',
    );
    const result = await completeGithubConnect(db.db, GITHUB_ENV, {
      organizationId,
      installationId: INSTALLATION_ID,
      connectedById: userId,
      state:
        otherState.mode === 'redirect'
          ? (new URL(otherState.url).searchParams.get('state') ?? undefined)
          : undefined,
      code: 'the-code',
      fetchImpl: githubFetch({ userInstallations: [Number(INSTALLATION_ID)] }),
    });
    expect(result).toEqual({
      ok: false,
      reason: 'That connection was started in a different workspace. Try again.',
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('refuses an installation the user cannot access, even with a valid state', async () => {
    // The real gate: GitHub lists the user's installations, and the target
    // installation is not among them — a signed state cannot substitute.
    const state = startGithubConnect(
      { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
      organizationId,
      'nonce-1',
    );
    const result = await completeGithubConnect(db.db, GITHUB_ENV, {
      organizationId,
      installationId: INSTALLATION_ID,
      connectedById: userId,
      state:
        state.mode === 'redirect'
          ? (new URL(state.url).searchParams.get('state') ?? undefined)
          : undefined,
      code: 'the-code',
      fetchImpl: githubFetch({ userInstallations: [99999] }),
    });
    expect(result).toEqual({
      ok: false,
      reason:
        'GitHub did not authorize your account for that installation. Install the app yourself, or ask its administrator to connect this workspace.',
    });
    expect(await connectorRow(db, organizationId)).toBeNull();
  });

  it('connects on the happy path, when GitHub authorizes the user and the install', async () => {
    const state = startGithubConnect(
      { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
      organizationId,
      'nonce-1',
    );
    const result = await completeGithubConnect(db.db, GITHUB_ENV, {
      organizationId,
      installationId: INSTALLATION_ID,
      connectedById: userId,
      state:
        state.mode === 'redirect'
          ? (new URL(state.url).searchParams.get('state') ?? undefined)
          : undefined,
      code: 'the-code',
      fetchImpl: githubFetch({ userInstallations: [Number(INSTALLATION_ID)] }),
    });
    expect(result).toEqual({ ok: true });
    const row = await connectorRow(db, organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBe(INSTALLATION_ID);
  });
});
