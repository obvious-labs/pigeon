import { generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { NextRequest } from 'next/server';

/**
 * The GitHub callback route against a production-shaped payload (run 4,
 * 2026-12-09): the query string GitHub sends — `installation_id` and the
 * code as strings, the state in the real signed format — flows through the
 * thin edge into completeGithubConnect, the connector row lands on success,
 * and every failure redirects with a reason code a run log can name. All
 * GitHub calls run offline through a stubbed global fetch; the state and
 * the app-JWT signing are real.
 */
import { and, eq } from 'drizzle-orm';

import { GET } from '@/app/api/connectors/github/callback/route';
import { startGithubConnect } from '@/core/connectors/connect';
import { readConnectorAccessToken } from '@/core/connectors/credentials';
import { isEncryptedCredential } from '@/core/connectors/crypto';
import { connector, organization, user } from '@/db/schema';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';

const mocked = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
}));

vi.mock('@/env', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, getEnv: () => mocked.env };
});
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: testState.db!.db,
    organizationId: testState.organizationId!,
    userId: testState.userId!,
    member: { role: 'owner' },
  }),
}));

const SECRET = 'test-secret';

const testState: {
  db?: Awaited<ReturnType<typeof testDb>>;
  organizationId?: string;
  userId?: string;
} = {};

const INSTALLATION_ID = '191011568'; // run 4's first production installation id, as a query string

function githubFetch(options: {
  userInstallations: number[];
  exchangeOk?: boolean;
  mintOk?: boolean;
}): typeof fetch {
  return (async (url: RequestInfo | URL) => {
    if (String(url) === 'https://github.com/login/oauth/access_token') {
      if (options.exchangeOk === false) {
        return Response.json({ error: 'bad_verification_code' });
      }
      return Response.json({ access_token: 'user-token' });
    }
    const path = String(url).replace('https://api.github.com', '');
    if (path === '/user/installations') {
      return Response.json({
        installations: options.userInstallations.map((id) => ({ id })),
      });
    }
    if (/^\/app\/installations\/[^/]+\/access_tokens$/.test(path)) {
      if (options.mintOk === false) {
        return Response.json({ message: 'boom' }, { status: 403 });
      }
      return Response.json({ token: 'installation-token', expires_at: '2026-12-09T00:00:00Z' });
    }
    return Response.json({ message: 'unexpected call' }, { status: 404 });
  }) as typeof fetch;
}

function callbackRequest(params: Record<string, string>): NextRequest {
  const search = new URLSearchParams(params).toString();
  return new NextRequest(`https://trypigeon.app/api/connectors/github/callback?${search}`);
}

function signedState(organizationId: string, nonce: string): string {
  const start = startGithubConnect(
    { betterAuthSecret: SECRET, githubAppSlug: 'pigeon-app' },
    organizationId,
    nonce,
  );
  if (start.mode !== 'redirect') throw new Error('expected a redirect');
  return new URL(start.url).searchParams.get('state')!;
}

async function connectorRow(organizationId: string) {
  const rows = await testState
    .db!.db.select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, 'github')))
    .limit(1);
  return rows[0] ?? null;
}

describe('GET /api/connectors/github/callback with a production-shaped payload', () => {
  let organizationId: string;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    testState.db = await testDb();
    const org = await testState.db.db.insert(organization).values(buildOrganization()).returning();
    const member = await testState.db.db.insert(user).values(buildUser()).returning();
    organizationId = org[0]!.id;
    testState.organizationId = organizationId;
    testState.userId = member[0]!.id;
    // The token mint signs the app JWT RS256, so the env mock needs a real
    // PEM — generated here, no secret material.
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    mocked.env = {
      betterAuthSecret: SECRET,
      githubAppId: 'app-id',
      githubPrivateKey: privateKey,
      githubAppClientId: 'client-id',
      githubAppClientSecret: 'client-secret',
    };
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    errorSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    // The happy-path test leaves the connected row; every later test's
    // "no row is written" assertion needs it gone.
    await testState.db!.db.delete(connector).where(eq(connector.kind, 'github'));
    errorSpy.mockClear();
  });

  it('connects when the string installation_id is listed for the user', async () => {
    // The discriminating run-4 shape: installation_id arrives as a query
    // string, GitHub lists it as a number, and the state is the real signed
    // format from the connect start. A coercion bug anywhere in the
    // comparison chain fails here.
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [Number(INSTALLATION_ID)] }));
    const response = await GET(
      callbackRequest({
        code: 'the-code',
        installation_id: INSTALLATION_ID,
        state: signedState(organizationId, 'nonce-1'),
      }),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-connected',
    );
    const row = await connectorRow(organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain(INSTALLATION_ID);
    expect(
      await readConnectorAccessToken(testState.db!.db, { organizationId, kind: 'github' }),
    ).toBe(INSTALLATION_ID);
  });

  it('names the failing step in the redirect and the log when the check fails', async () => {
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [99999] }));
    const response = await GET(
      callbackRequest({
        code: 'the-code',
        installation_id: INSTALLATION_ID,
        state: signedState(organizationId, 'nonce-2'),
      }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-failed&reason=installation_not_listed',
    );
    expect(await connectorRow(organizationId)).toBeNull();
    // The structured line run 5 greps for: one event, the reason code, no
    // token, code or state value in it.
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(errorSpy.mock.calls[0]![0] as string) as Record<string, string>;
    expect(logged).toMatchObject({
      event: 'github_connect_failed',
      code: 'installation_not_listed',
      installationId: INSTALLATION_ID,
    });
    expect(logged.reason).not.toContain('user-token');
  });

  it('names a missing installation_id before anything else runs', async () => {
    // GH-2: state + code with no installation_id is now the existing-
    // installation trip's shape, so a bare hit carries only a code — no
    // installation_id and no state of ours — and is refused by name.
    const response = await GET(callbackRequest({ code: 'the-code' }));
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-failed&reason=missing_installation_id',
    );
    expect(await connectorRow(organizationId)).toBeNull();
  });

  it('names the token mint as the failed step in the redirect', async () => {
    vi.stubGlobal(
      'fetch',
      githubFetch({ userInstallations: [Number(INSTALLATION_ID)], mintOk: false }),
    );
    const response = await GET(
      callbackRequest({
        code: 'the-code',
        installation_id: INSTALLATION_ID,
        state: signedState(organizationId, 'nonce-3'),
      }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-failed&reason=installation_token_mint_failed',
    );
    expect(await connectorRow(organizationId)).toBeNull();
  });

  // GH-2 (todo_ziCJWgKI, Dec 10): the org that already has the app installed
  // never comes back through installations/new — the "Use an existing
  // installation" trip returns code + state with NO installation_id, and the
  // callback picks the installation from GET /user/installations.
  it('connects the existing-installation return that carries code and state but no installation_id', async () => {
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [190755418] }));
    const response = await GET(
      callbackRequest({ code: 'the-code', state: signedState(organizationId, 'nonce-4') }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-connected',
    );
    const row = await connectorRow(organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain('190755418');
    expect(
      await readConnectorAccessToken(testState.db!.db, { organizationId, kind: 'github' }),
    ).toBe('190755418');
  });

  it('says no usable installation when the authorized user can reach none', async () => {
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [] }));
    const response = await GET(
      callbackRequest({ code: 'the-code', state: signedState(organizationId, 'nonce-5') }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-failed&reason=no_usable_installation',
    );
    expect(await connectorRow(organizationId)).toBeNull();
  });

  // The update-shaped authorization return (GH-2): GitHub re-prompts the
  // authorization when someone with an existing installation changes its
  // access, and the callback comes back with installation_id + code but no
  // state of ours. The user-authorization code plus the /user/installations
  // check are the proof; the session names the workspace.
  it('connects the update-shaped authorization return that carries installation_id and code without state', async () => {
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [Number(INSTALLATION_ID)] }));
    const response = await GET(
      callbackRequest({ code: 'the-code', installation_id: INSTALLATION_ID }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-connected',
    );
    const row = await connectorRow(organizationId);
    expect(row?.state).toBe('connected');
    expect(row?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(row!.accessToken!)).toBe(true);
    expect(row?.accessToken).not.toContain(INSTALLATION_ID);
    expect(
      await readConnectorAccessToken(testState.db!.db, { organizationId, kind: 'github' }),
    ).toBe(INSTALLATION_ID);
  });

  it('refuses a settings return that carries no authorization proof', async () => {
    vi.stubGlobal('fetch', githubFetch({ userInstallations: [Number(INSTALLATION_ID)] }));
    const response = await GET(
      callbackRequest({ installation_id: INSTALLATION_ID, setup_action: 'update' }),
    );
    expect(response.headers.get('location')).toBe(
      'https://trypigeon.app/connectors?connect=github-failed&reason=unverified_return',
    );
    expect(await connectorRow(organizationId)).toBeNull();
  });
});
