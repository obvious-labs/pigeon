import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  completeGmailConsent,
  ensureWorkspaceForUser,
  fetchRecentMailPreview,
  getSetupState,
  goToSetupStep,
  isSetupIncomplete,
  releaseAmi,
  runSetupRead,
  setAutonomy,
  startGmailConsent,
} from './service';
import {
  SUPPORT_ADDRESS_ERROR,
  MAIL_PREVIEW_ERROR,
  SETUP_READ_ERROR,
  GMAIL_CONSENT_ERROR,
} from '@/core/shared/text';
import {
  GMAIL_IDENTITY_IS_PIGEON_USER_ERROR,
  MISSING_CONSENT_TOKEN_ERROR,
  NO_MAILBOX_ERROR,
} from './service';
import { buildGmailState, verifyGmailState } from '@/integrations/gmail/oauth';
import {
  getConnector,
  insertOrganization,
  listOrganizationsForUser,
  listPigeonholes,
} from '@/data-access/setup';
import { getConnectorCredentials, upsertConnector } from '@/data-access/connector-credentials';
import { readConnectorCredentials } from '@/core/connectors/credentials';
import { isEncryptedCredential } from '@/core/connectors/crypto';
import { getOrganizationBySupportAddress } from '@/data-access/email-intake';
import { buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { organization, pigeonhole, user } from '@/db/schema';
import { seedAutonomyFor } from './builtin-pigeonholes';
import { createAmiDouble } from '@/emulated/ami-double';
import { createGmailDouble } from '@/emulated/gmail-double';
import { createSignupAlertDouble } from '@/emulated/signup-alert-double';

/**
 * The setup domain over PGlite, with the scripted Gmail and Ami doubles
 * (decision 0008's emulated mode): workspace creation on first sign-in
 * (W-5), the consent round-trip (W-7), Ami's first read (W-8), the leash
 * and release (W-9), and the setup-incomplete check behind W-10's redirect.
 */

const EMULATED_ENV = {
  appEnv: 'ci' as const,
  appUrl: 'https://app.trypigeon.test',
  betterAuthSecret: 'test-secret',
};
const REAL_ENV = {
  appEnv: 'production' as const,
  appUrl: 'https://app.trypigeon.test',
  googleClientId: 'client-id',
  googleClientSecret: 'client-secret',
  betterAuthSecret: 'test-secret',
};

describe('setup service over PGlite with the scripted doubles', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let userId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values(buildUser()).returning();
    userId = users[0]!.id;
  });

  describe('workspace creation on first sign-in (W-5)', () => {
    it('names a work-address workspace after the company and seeds the eight pigeonholes', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      expect(organization.name).toBe('Acme');
      expect(organization.slug).toBe('acme');
      expect(organization.setupStep).toBe(1);
      expect(organization.setupFinishedAt).toBeNull();

      const holes = await listPigeonholes(db, organization.id);
      expect(holes).toHaveLength(8);
      // Rows come back unordered; the seeded set is what the criteria fix.
      expect([...holes.map((hole) => hole.name)].sort()).toEqual(
        [
          'How-to',
          'Bug',
          'Billing',
          'Feature request',
          'Urgent',
          'Needs a human',
          'Kind words',
          'Shooed',
        ].sort(),
      );
      expect(holes.every((hole) => hole.description !== '')).toBe(true);
      // Readers address the built-ins by hyphenated key (visitor handoff's
      // 'needs-a-human', Ami settings' 'how-to'); the seed writes the same
      // shape. An underscore key here made the widget handoff 503 in every
      // sign-up workspace (T7, 2026-12-09) — and made only the hand-seeded
      // demo workspace work (A-1).
      const keys = holes.map((hole) => hole.nameKey);
      expect(keys).toContain('needs-a-human');
      expect(keys).toContain('how-to');
      expect(keys.every((key) => !key.includes('_'))).toBe(true);
      expect(keys.sort()).toEqual(
        [
          'bug',
          'billing',
          'how-to',
          'feature-request',
          'urgent',
          'needs-a-human',
          'kind-words',
          'shooed',
        ].sort(),
      );

      const orgs = await listOrganizationsForUser(db, userId);
      expect(orgs).toHaveLength(1);
    });

    it('names a personal-address workspace after the person, never the mail provider', async () => {
      const organization = await ensureWorkspaceForUser(db, { id: userId, email: 'sam@gmail.com' });
      expect(organization.name).toBe("Sam's workspace");
      expect(organization.name.toLowerCase()).not.toContain('gmail');
    });

    it('returns the same workspace untouched on the next sign-in', async () => {
      const first = await ensureWorkspaceForUser(db, { id: userId, email: 'ops@acme.example' });
      const second = await ensureWorkspaceForUser(db, { id: userId, email: 'ops@acme.example' });
      expect(second.id).toBe(first.id);

      const holes = await listPigeonholes(db, second.id);
      expect(holes).toHaveLength(8);
    });

    it('alerts the team channel with the workspace name and actor email (OD-3)', async () => {
      const signupAlert = createSignupAlertDouble();
      const organization = await ensureWorkspaceForUser(
        db,
        { id: userId, email: 'ops@acme.example' },
        { signupAlertEmulated: signupAlert },
      );
      expect(signupAlert.outbox).toHaveLength(1);
      const sent = signupAlert.outbox[0]!;
      expect(sent.signup.workspaceName).toBe('Acme');
      expect(sent.signup.actorEmail).toBe('ops@acme.example');
      expect(sent.signup.signedUpAt).toBe(organization.createdAt.toISOString());
      expect(sent.text).toBe('New workspace: Acme signed up by ops@acme.example');
    });

    it('alerts only on creation, never on the untouched idempotent return', async () => {
      const signupAlert = createSignupAlertDouble();
      await ensureWorkspaceForUser(
        db,
        { id: userId, email: 'ops@acme.example' },
        { signupAlertEmulated: signupAlert },
      );
      await ensureWorkspaceForUser(
        db,
        { id: userId, email: 'ops@acme.example' },
        { signupAlertEmulated: signupAlert },
      );
      expect(signupAlert.outbox).toHaveLength(1);
    });

    it('fires no alert when the webhook is unset (the sender is inert, OD-3)', async () => {
      // The default path builds the real sender from getEnv(); the vitest
      // environment derives appEnv ci with no SLACK_SIGNUP_WEBHOOK_URL
      // configured, so the sender is inert and fetch is never reached.
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      await ensureWorkspaceForUser(db, { id: userId, email: 'ops@acme.example' });
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  /**
   * Runs the emulated start (which writes nothing) and returns the signed
   * state the local callback URL carries — the same one the browser would
   * present to the callback route.
   */
  async function emulatedStateFor(organizationId: string, address: string): Promise<string> {
    const started = await startGmailConsent(db, {
      env: EMULATED_ENV,
      organizationId,
      supportAddress: address,
    });
    if (!started.ok) throw new Error(started.error);
    return new URL(started.url, EMULATED_ENV.appUrl).searchParams.get('state')!;
  }

  describe('step 1: the consent round-trip (W-7)', () => {
    it('refuses a malformed address with the criteria copy before anything opens', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await startGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        supportAddress: 'not-an-email',
      });
      expect(result).toEqual({ ok: false, error: SUPPORT_ADDRESS_ERROR });
      expect(SUPPORT_ADDRESS_ERROR).toContain('Enter an email address, like name@example.com');

      const after = await getSetupState(db, organization.id);
      expect(after?.organization.supportAddress).toBeNull();
      expect(after?.gmail).toBeUndefined();
    });

    /**
     * Audit finding 4 (2026-12-09): startGmailConsent once persisted the
     * support address before Google proved anything. startConsentAction is
     * callable at any time — including after setup — by any signed-in
     * member, so the write let an abandoned consent silently re-point a
     * connected workspace's inbound mail. Start now persists nothing; the
     * typed address rides the signed state to the callback.
     */
    it('writes nothing on start; the typed address rides the signed callback state', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await startGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        supportAddress: '  support@acme.example ',
      });
      expect(result).toMatchObject({ ok: true });
      expect(result.ok && result.url.startsWith('/api/connectors/gmail/callback?state=')).toBe(
        true,
      );
      // The row is untouched — this is the acceptance proof for start.
      const after = await getSetupState(db, organization.id);
      expect(after?.organization.supportAddress).toBeNull();
      expect(after?.gmail).toBeUndefined();

      // The signed state is the only carrier of the typed address.
      const state = verifyGmailState(
        new URL(result.ok ? result.url : '', EMULATED_ENV.appUrl).searchParams.get('state') ?? '',
        EMULATED_ENV.betterAuthSecret,
      );
      expect(state).toMatchObject({
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
      });
    });

    /**
     * AL-10: a consent trip begun from a replayed wizard must carry the
     * replay marker in its signed state, so a refusal's return keeps the
     * replay on the address. The flag rides startGmailConsent's input; the
     * real start's consent URL embeds the same signed state the callback
     * verifies, so decoding it proves the binding.
     */
    it('binds the replay marker into the state when the trip began from a replayed wizard (AL-10)', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const started = await startGmailConsent(db, {
        env: REAL_ENV,
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
        replay: true,
      });
      expect(started.ok).toBe(true);
      if (!started.ok) return;
      const state = new URL(started.url).searchParams.get('state')!;
      expect(verifyGmailState(state, REAL_ENV.betterAuthSecret).replay).toBe(true);

      // Without the flag the state stays marker-free (a first-run trip).
      const firstRun = await startGmailConsent(db, {
        env: REAL_ENV,
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
      });
      expect(firstRun.ok).toBe(true);
      if (!firstRun.ok) return;
      const firstState = new URL(firstRun.url).searchParams.get('state')!;
      // The verified contract: no marker decodes as `undefined` (a legacy
      // address-only state decodes identically), never a literal false.
      expect(verifyGmailState(firstState, REAL_ENV.betterAuthSecret).replay).toBeUndefined();
    });

    it('records the connection with read-and-send scopes and stays on step 1', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'support@acme.example'),
      });
      expect(result.ok).toBe(true);

      const gmail = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
      expect(gmail?.state).toBe('connected');
      expect(gmail?.scopes).toBe('read,send');

      // Emulated completion is a real completion: the signed state's typed
      // address is the first and only write of the support address.
      const after = await getSetupState(db, organization.id);
      expect(after?.organization.supportAddress).toBe('support@acme.example');
      expect(after?.organization.setupStep).toBe(1);
      expect(after?.gmail?.state).toBe('connected');
    });

    it('refuses a forged or expired state in real mode with a sentence', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await completeGmailConsent(db, {
        sessionUserId: userId,
        env: REAL_ENV,
        organizationId: organization.id,
        code: 'real-code',
        state: 'forged.state.0.sig',
      });
      expect(result.ok).toBe(false);
      expect(result.redirectTo).toBe('/onboarding?step=1');
      // The SignedStateError is designed copy for the person, not a leak
      // (OD-9 S-7): the exact words survive the catch.
      expect(result.error).toBe('OAuth state signature mismatch.');
    });

    it('says the fixed sentence and logs the raw error when the token exchange fails (OD-9 S-7)', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      // A raw provider-shaped failure, the kind the ternary used to pass
      // through to ?error= verbatim.
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('getaddrinfo ENOTFOUND oauth2.googleapis.com'));
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-7',
          ),
        });
        expect(result).toEqual({
          ok: false,
          redirectTo: '/onboarding?step=1',
          error: GMAIL_CONSENT_ERROR,
        });
        // The raw failure stays diagnosable server-side.
        expect(logged).toHaveBeenCalled();
        // And a failed exchange stores nothing.
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
        const after = await getSetupState(db, organization.id);
        expect(after?.organization.supportAddress ?? null).toBeNull();
      } finally {
        fetchSpy.mockRestore();
        logged.mockRestore();
      }
    });

    /**
     * The wrong-account connect (2026-12-09): Google consented whichever
     * account the browser session held, and the callback stored it without
     * checking it against the typed support address. The callback must
     * refuse a mismatch loudly — naming both addresses — and store nothing.
     */
    function fakeIdToken(email: string): string {
      const payload = Buffer.from(JSON.stringify({ email })).toString('base64url');
      return `fake-header.${payload}.fake-signature`;
    }

    function googleTokenFetch(body: Record<string, unknown>): typeof fetch {
      return (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
    }

    it('refuses a granted account that does not match the typed support address and stores nothing', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken('ops@workspace.example'),
        }),
      );
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          // A well-formed state: the refusal must come from the account
          // check, not the state check.
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-1',
          ),
        });
        expect(result.ok).toBe(false);
        expect(result.error).toContain('ops@workspace.example');
        expect(result.error).toContain('support@acme.example');
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
        // The state check proves the workspace, never the account — so the
        // refusal must also leave the support address row unwritten (audit
        // finding 4): nothing at all is stored on a mismatch.
        const after = await getSetupState(db, organization.id);
        expect(after?.organization.supportAddress).toBeNull();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('refuses a consent whose account Google never reported and stores nothing', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(googleTokenFetch({ access_token: 'at-1' }));
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-1',
          ),
        });
        expect(result.ok).toBe(false);
        expect(result.error).toContain('support@acme.example');
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
        const after = await getSetupState(db, organization.id);
        expect(after?.organization.supportAddress).toBeNull();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('connects a granted account that matches the typed support address', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await startGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          refresh_token: 'rt-1',
          id_token: fakeIdToken('support@acme.example'),
        }),
      );
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-1',
          ),
        });
        expect(result.ok).toBe(true);
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        const credentials = await getConnectorCredentials(db, {
          organizationId: organization.id,
          kind: 'gmail',
        });
        expect(stored?.state).toBe('connected');
        expect(stored?.externalAccount).toBe('support@acme.example');
        expect(credentials?.accessToken).toBeTruthy();
        expect(isEncryptedCredential(credentials!.accessToken!)).toBe(true);
        expect(credentials?.accessToken).not.toContain('at-1');
        // The discarded refresh token (2026-12-09): the access token dies in
        // about an hour, so the long-lived credential must be stored encrypted too.
        expect(credentials?.refreshToken).toBeTruthy();
        expect(isEncryptedCredential(credentials!.refreshToken!)).toBe(true);
        expect(credentials?.refreshToken).not.toContain('rt-1');
        const decoded = await readConnectorCredentials(db, {
          organizationId: organization.id,
          kind: 'gmail',
        });
        expect(decoded?.accessToken).toBe('at-1');
        expect(decoded?.refreshToken).toBe('rt-1');
        // Audit finding 4: the matched consent is the first and only write of
        // the support address, stored lower-cased.
        const after = await getSetupState(db, organization.id);
        expect(after?.organization.supportAddress).toBe('support@acme.example');
        // And the hour itself must be tracked, or the refresh token is
        // decorative: expiry lands about now + Google's reported lifetime.
        expect(credentials?.accessTokenExpiresAt?.getTime()).toBeGreaterThan(
          Date.now() + 3500 * 1000,
        );
      } finally {
        fetchSpy.mockRestore();
      }
    });

    /**
     * The session-takeover regression (todo_Z9fgFlHU, the Dec 10 checker
     * repro): a Connectors-page consent trip whose granted identity belongs
     * to a DIFFERENT Pigeon user is refused — nothing is stored, and the
     * return is the Connectors page with the honest sentence, never the
     * setup wizard and never a 404. The session itself cannot be swapped
     * here by construction: the connect path never calls Better Auth, so
     * the signed-in person's session survives every branch of this flow.
     */
    it('refuses a Connectors-page trip whose granted identity belongs to another Pigeon user', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      // The typed support address is another person's sign-in identity: a
      // Pigeon user already exists with it, and that user is not the one
      // completing the consent.
      await db.insert(user).values(buildUser({ email: 'imani@fieldnote.example' }));
      const warned: string[] = [];
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
        warned.push(args.join(' '));
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken('imani@fieldnote.example'),
        }),
      );
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'imani@fieldnote.example',
            REAL_ENV.betterAuthSecret,
            'nonce-1',
            { connectors: true },
          ),
        });
        expect(result.ok).toBe(false);
        expect(result.error).toBe(GMAIL_IDENTITY_IS_PIGEON_USER_ERROR);
        // Back to the Connectors page with the sentence — never the wizard.
        expect(result.redirectTo).toBe('/connectors');
        // Nothing was stored: no connector row, no support-address write —
        // the other person's Google account never reaches this workspace.
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
        const after = await getSetupState(db, organization.id);
        expect(after?.organization.supportAddress).toBeNull();
        // AL-11: the new branch logs once, with its reason code and the
        // workspace id, and never the address.
        const refusalLines = warned
          .filter((line) => line.startsWith('gmail consent refused:'))
          .filter((line) => line.includes('identity_is_pigeon_user'));
        expect(refusalLines).toHaveLength(1);
        expect(refusalLines[0]).toContain(`org=${organization.id}`);
        expect(refusalLines[0]).not.toContain('imani@fieldnote.example');
      } finally {
        warnSpy.mockRestore();
        fetchSpy.mockRestore();
      }
    });

    /**
     * The identity guard's allowed half (todo_Z9fgFlHU): the session user's
     * OWN sign-in address stays connectable — a one-person workspace's
     * support mailbox is often its owner's address — and a Connectors-page
     * success lands back on /connectors, not in the setup wizard.
     */
    it('still connects the session user\u2019s own sign-in address and returns a Connectors-page trip to /connectors', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const owner = await db.select().from(user).where(eq(user.id, userId)).limit(1);
      const ownerEmail = owner[0]!.email;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken(ownerEmail),
        }),
      );
      try {
        const result = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            ownerEmail,
            REAL_ENV.betterAuthSecret,
            'nonce-1',
            { connectors: true },
          ),
        });
        expect(result.ok).toBe(true);
        expect(result.redirectTo).toBe('/connectors?connect=gmail-connected');
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored?.state).toBe('connected');
        expect(stored?.externalAccount).toBe(ownerEmail);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    /**
     * AL-11 (Dec 10 audit): every handled refusal in completeGmailConsent
     * writes exactly ONE warning — a stable reason code plus workspace id,
     * never the address or any token — so a production failure like the
     * owner's Dec 9 connect leaves a trace in the log.
     */
    it('writes one warning per handled refusal branch, with a reason code and workspace id and never the address', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const warned: string[] = [];
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args) => {
        warned.push(args.join(' '));
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken('ops@workspace.example'),
        }),
      );
      try {
        // missing_code_or_state.
        await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: undefined,
          state: undefined,
        });
        // wrong_workspace (a state signed for another workspace).
        await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            'another-org',
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-w',
          ),
        });
        // not_configured (real mode, no Google credentials).
        await completeGmailConsent(db, {
          sessionUserId: userId,
          env: { ...EMULATED_ENV, appEnv: 'production' as const },
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            EMULATED_ENV.betterAuthSecret,
            'nonce-nc',
          ),
        });
        // account_mismatch (Google consented a different account).
        await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-m',
          ),
        });
        // state_expired (SignedStateError, its own code).
        await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-e',
          ),
          now: Date.now() + 11 * 60 * 1000,
        });
        const lines = warned.filter((line) => line.startsWith('gmail consent refused:'));
        const reasons = lines.map((line) => /reason=([a-z_]+)/.exec(line)?.[1]);
        expect(reasons).toEqual([
          'missing_code_or_state',
          'wrong_workspace',
          'not_configured',
          'account_mismatch',
          'state_expired',
        ]);
        for (const line of lines) {
          expect(line).toContain(`org=${organization.id}`);
          // Privacy (AL-11): the refusal sentences name addresses; the log
          // line must never carry one, nor any token.
          expect(line).not.toContain('support@acme.example');
          expect(line).not.toContain('ops@workspace.example');
          expect(line).not.toContain('at-1');
        }
        // Nothing was stored by any of the refusals.
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
      } finally {
        warnSpy.mockRestore();
        fetchSpy.mockRestore();
      }
    });

    /**
     * AL-10 (Dec 10 audit): a failed consent trip returns to step 1 with
     * the typed address in the field and the replay still on the URL — the
     * owner's Dec 9 failure landed on an empty first-run step 1 instead.
     */
    it('returns the mismatch refusal to the replay with the typed address, and without the marker for a first-run trip', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken('ops@workspace.example'),
        }),
      );
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        // The replay trip: the return keeps replay=1 AND the typed address.
        const replayResult = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-r',
            { replay: true },
          ),
        });
        expect(replayResult.ok).toBe(false);
        expect(replayResult.typedAddress).toBe('support@acme.example');
        expect(replayResult.redirectTo).toContain('replay=1');
        expect(replayResult.redirectTo).toContain('resumed=1');
        expect(replayResult.redirectTo).toContain('step=1');
        expect(replayResult.error).toContain('support@acme.example');

        // The same refusal on a first-run trip returns to plain step 1,
        // still with the typed address.
        const plainResult = await completeGmailConsent(db, {
          sessionUserId: userId,
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(
            organization.id,
            'support@acme.example',
            REAL_ENV.betterAuthSecret,
            'nonce-p',
          ),
        });
        expect(plainResult.ok).toBe(false);
        expect(plainResult.typedAddress).toBe('support@acme.example');
        expect(plainResult.redirectTo).not.toContain('replay=1');
        expect(plainResult.redirectTo).toContain('step=1');
      } finally {
        fetchSpy.mockRestore();
        warnSpy.mockRestore();
      }
    });

    /**
     * Audit finding 4's backstop: even if two workspaces reach for the same
     * proven address, the lower-cased unique index refuses the second claim.
     * The winner in pre-existing data is whoever completed consent (with a
     * connected connector); a second completion gets a sentence, not a stack.
     */
    it('refuses a second workspace claiming an address a connected workspace holds', async () => {
      const first = await ensureWorkspaceForUser(db, { id: userId, email: 'ops@acme.example' });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: first.id,
        code: 'emulated',
        state: await emulatedStateFor(first.id, 'support@acme.example'),
      });

      const second = await insertOrganization(db, { name: 'Other', slug: 'other' });

      // The index itself, at the data layer — in both cases the lookup will
      // lower-case (an attacker cannot dodge it by changing case).
      await expect(
        db
          .update(organization)
          .set({ supportAddress: 'support@acme.example' })
          .where(eq(organization.id, second.id)),
      ).rejects.toThrow();
      await expect(
        db
          .update(organization)
          .set({ supportAddress: 'SUPPORT@ACME.EXAMPLE' })
          .where(eq(organization.id, second.id)),
      ).rejects.toThrow();

      // And through the consent flow: a sentence for step 1, no connector.
      const result = await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: second.id,
        code: 'emulated',
        state: await emulatedStateFor(second.id, 'support@acme.example'),
      });
      expect(result.ok).toBe(false);
      expect(result.error).toContain('already connected to another workspace');
      const secondConnector = await getConnector(db, {
        organizationId: second.id,
        kind: 'gmail',
      });
      expect(secondConnector).toBeUndefined();

      // The first (connected) workspace still holds the address.
      const holder = await getOrganizationBySupportAddress(db, 'support@acme.example');
      expect(holder?.id).toBe(first.id);
    });

    /**
     * Audit finding 4's acceptance (d): inbound routing still resolves the
     * right workspace, from the single proven write, case-insensitively.
     */
    it('routes inbound mail for the proven address to the consenting workspace only', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'Support@ACME.example'),
      });

      const resolved = await getOrganizationBySupportAddress(db, 'support@ACME.example');
      expect(resolved?.id).toBe(organization.id);

      // An address nobody consented to lands nowhere.
      const unmapped = await getOrganizationBySupportAddress(db, 'support@other.example');
      expect(unmapped).toBeUndefined();
    });
  });

  describe('step 2: Ami reads the recent mail (W-8)', () => {
    it('sorts the scripted inbox through the Ami double and tallies by name', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'support@acme.example'),
      });

      const holes = await listPigeonholes(db, organization.id);
      const billing = holes.find((hole) => hole.nameKey === 'billing');
      expect(billing).toBeDefined();
      // A scripted one-message inbox of its own: the default inbox now
      // carries the seeded handoff arrivals too (W-39), and this test's
      // tally expects exactly one sorted message.
      const gmail = createGmailDouble({
        inbox: [
          {
            threadId: 'thread-dark-mode',
            from: 'nell@acme.example',
            to: 'support@birdseed.example',
            subject: 'Dark mode, please',
            body: 'Any chance of a dark theme? My eyes are tired.',
            receivedAt: '2026-12-08T09:00:00.000Z',
          },
        ],
      });
      const ami = createAmiDouble({ sorting: { pigeonholeId: billing!.id, confidence: 95 } });

      const result = await runSetupRead(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        gmailEmulated: gmail,
        amiEmulated: ami,
      });
      if ('error' in result) throw new Error(result.error);
      expect(result.read.sorted).toBe(1);
      expect(result.read.tallies).toEqual([
        { pigeonholeId: billing!.id, pigeonholeName: 'Billing', count: 1 },
      ]);
    });

    it('refuses to read before the support inbox is connected', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await runSetupRead(db, { env: EMULATED_ENV, organizationId: organization.id });
      expect(result).toEqual({ error: NO_MAILBOX_ERROR, notConnected: true });
    });

    /**
     * The mailbox-read 500 (2026-12-09) and the empty-inbox fix that
     * superseded PR #65's empty state: a connector row that says connected
     * but never minted a consent token — the broken connect's shape on
     * production — cannot read a single message. The read surfaces that as
     * a reconnect error, not the benign empty-mailbox copy, and never a
     * throw. A workspace with no connector row at all keeps the honest
     * empty-mailbox state (the test above).
     */
    it('surfaces a reconnect error when a connected row has no consent token in a real mode', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await upsertConnector(db, {
        organizationId: organization.id,
        kind: 'gmail',
        state: 'connected',
        scopes: 'read,send',
        externalAccount: 'support@example.com',
        // No accessToken: the callback never completed its exchange.
      });
      const result = await runSetupRead(db, { env: REAL_ENV, organizationId: organization.id });
      expect(result).toEqual({ error: MISSING_CONSENT_TOKEN_ERROR });
    });

    /**
     * The demo-mailbox verdict (todo_O780tOC1, 2026-12-09): the emulated
     * double must be unreachable for a mailbox read in a deployed
     * environment, even when a caller forces the mode past
     * resolveAdapterMode. Without the guard this test fails — the read
     * served the scripted inbox to a production env (decision 0008, the
     * reverse direction of the startup guard).
     */
    it('refuses the emulated adapter for a mailbox read in a deployed environment, even when the mode is forced', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await upsertConnector(db, {
        organizationId: organization.id,
        kind: 'gmail',
        state: 'connected',
        scopes: 'read,send',
        externalAccount: 'support@example.com',
      });
      const holes = await listPigeonholes(db, organization.id);
      const billing = holes.find((hole) => hole.nameKey === 'billing');
      expect(billing).toBeDefined();
      await expect(
        runSetupRead(db, {
          env: REAL_ENV,
          mode: 'emulated',
          organizationId: organization.id,
          gmailEmulated: createGmailDouble(),
          amiEmulated: createAmiDouble({ sorting: { pigeonholeId: billing!.id, confidence: 95 } }),
        }),
      ).rejects.toThrow(/emulated adapter cannot serve a mailbox read/);
    });

    it('returns a sentence, not a throw, when a real-mode adapter cannot run', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await upsertConnector(db, {
        organizationId: organization.id,
        kind: 'gmail',
        state: 'connected',
        scopes: 'read,send',
        externalAccount: 'support@example.com',
        accessToken: 'token-without-a-gateway-key',
      });
      // REAL_ENV carries no AI gateway key, so the real Ami adapter
      // refuses at construction — the same escape hatch that 500ed before
      // the catch. The read returns the fixed sentence (OD-9 S-7), and the
      // construction failure is logged, not surfaced.
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      const result = await runSetupRead(db, { env: REAL_ENV, organizationId: organization.id });
      expect(result).toEqual({ error: SETUP_READ_ERROR });
      expect(logged).toHaveBeenCalled();
      logged.mockRestore();
    });
  });

  /**
   * Step 1's past-mail preview (the hardcoded-samples defect, 2026-12-09):
   * the connected branch's "Bring in past mail?" list used to render the
   * prototype's placeholder rows as the user's own mail. The fetch behind
   * the preview must return the connected mailbox's real messages — the
   * scripted doubles here — or the honest states.
   */
  describe('step 1: the past-mail preview fetch (the hardcoded-samples defect, 2026-12-09)', () => {
    it('returns the scripted inbox\u2019s real messages newest first, nothing persisted', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'support@acme.example'),
      });
      const gmail = createGmailDouble({
        inbox: [
          {
            threadId: 'thread-older',
            from: 'Nell Abara <nell@acme.example>',
            to: 'support@birdseed.example',
            subject: 'Dark mode, please',
            body: 'Any chance of a dark theme?',
            receivedAt: '2026-12-08T09:00:00.000Z',
          },
          {
            threadId: 'thread-newer',
            from: 'viktor.elmgren@tidewater.example',
            to: 'support@birdseed.example',
            subject: 'Changing our renewal terms',
            body: 'Who should I speak to?',
            receivedAt: '2026-12-08T10:05:00.000Z',
          },
        ],
      });

      const result = await fetchRecentMailPreview(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        gmailEmulated: gmail,
      });
      if ('error' in result) throw new Error(result.error);
      expect(result.messages).toEqual([
        {
          id: 'thread-newer',
          sender: 'viktor.elmgren@tidewater.example',
          subject: 'Changing our renewal terms',
          receivedAt: '2026-12-08T10:05:00.000Z',
        },
        {
          id: 'thread-older',
          sender: 'Nell Abara',
          subject: 'Dark mode, please',
          receivedAt: '2026-12-08T09:00:00.000Z',
        },
      ]);
    });

    it('returns no messages for a connected empty mailbox \u2014 the honest empty state', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'support@acme.example'),
      });
      const gmail = createGmailDouble({ inbox: [] });

      const result = await fetchRecentMailPreview(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        gmailEmulated: gmail,
      });
      expect(result).toEqual({ messages: [] });
    });

    it('refuses to read before the support inbox is connected', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await fetchRecentMailPreview(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
      });
      expect(result).toEqual({ error: NO_MAILBOX_ERROR, notConnected: true });
    });

    it('says the failure when the mailbox read fails, never a throw or a made-up row', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        sessionUserId: userId,
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: await emulatedStateFor(organization.id, 'support@acme.example'),
      });
      const gmail = createGmailDouble();
      // A deliberately raw provider detail: none of it may reach the result
      // (OD-9 S-7) — the person reads the fixed sentence, the log keeps the
      // detail.
      gmail.switches.failWith('down', 'Gmail API 503: backendError trace-9931');
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await fetchRecentMailPreview(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        gmailEmulated: gmail,
      });
      expect(result).toEqual({ error: MAIL_PREVIEW_ERROR });
      expect(logged).toHaveBeenCalled();
      logged.mockRestore();
    });
  });

  describe('step 4: the leash and the release (W-9, W-10)', () => {
    it('sets one pigeonhole\u2019s autonomy and refuses unknown levels loudly', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const holes = await listPigeonholes(db, organization.id);
      const billing = holes.find((hole) => hole.nameKey === 'billing')!;

      await setAutonomy(db, {
        organizationId: organization.id,
        pigeonholeId: billing.id,
        level: 'send',
      });
      const after = await listPigeonholes(db, organization.id);
      expect(after.find((hole) => hole.id === billing.id)?.autonomy).toBe('send');

      await expect(
        setAutonomy(db, {
          organizationId: organization.id,
          pigeonholeId: billing.id,
          level: 'autonomous',
        }),
      ).rejects.toThrow('Unknown leash level: autonomous');
    });

    it('before release setup is incomplete; after it, it is not', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const before = await getSetupState(db, organization.id);
      expect(before && isSetupIncomplete(before)).toBe(true);

      await releaseAmi(
        db,
        organization.id,
        { startingAutonomy: 'draft_only' },
        new Date('2026-12-08T12:00:00Z'),
      );
      const after = await getSetupState(db, organization.id);
      expect(after?.finished).toBe(true);
      expect(after && isSetupIncomplete(after)).toBe(false);
    });

    it('rewrites the untuned holes still on their starting level (CK-2)', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      // Billing ships on Ask first; a release with Draft only as the
      // starting autonomy moves the untouched hole.
      const holes = await listPigeonholes(db, organization.id);
      const billing = holes.find((hole) => hole.nameKey === 'billing')!;
      expect(billing.autonomy).toBe(seedAutonomyFor('billing'));
      expect(billing.tuned).toBe(false);

      await releaseAmi(db, organization.id, { startingAutonomy: 'draft_only' });

      const after = await listPigeonholes(db, organization.id);
      expect(after.find((hole) => hole.id === billing.id)?.autonomy).toBe('draft_only');
    });

    it('a tuned hole keeps its level on a replay, even deliberately back on its starting level (CK-2 retest)', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const holes = await listPigeonholes(db, organization.id);
      const billing = holes.find((hole) => hole.nameKey === 'billing')!;
      // The defect this pins: the team changed Billing in Pigeonholes
      // settings, then chose its starting level again on purpose. The
      // seed-default read alone cannot tell that from a hole never touched.
      await db
        .update(pigeonhole)
        .set({ autonomy: 'send', tuned: true })
        .where(eq(pigeonhole.id, billing.id));
      await db
        .update(pigeonhole)
        .set({ autonomy: seedAutonomyFor('billing') })
        .where(eq(pigeonhole.id, billing.id));

      await releaseAmi(db, organization.id, { startingAutonomy: 'draft_only' });

      const after = await listPigeonholes(db, organization.id);
      expect(after.find((hole) => hole.id === billing.id)?.autonomy).toBe(
        seedAutonomyFor('billing'),
      );
      expect(after.find((hole) => hole.id === billing.id)?.tuned).toBe(true);
    });

    it('a legacy row with no tuned flag behaves as today (CK-2 retest)', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const holes = await listPigeonholes(db, organization.id);
      const urgent = holes.find((hole) => hole.nameKey === 'urgent')!;
      // A pre-flag row tuned away from its seed (tuned reads false because
      // the column did not exist) keeps its level — today's rule, unchanged.
      await db.update(pigeonhole).set({ autonomy: 'send' }).where(eq(pigeonhole.id, urgent.id));

      await releaseAmi(db, organization.id, { startingAutonomy: 'draft_only' });

      const after = await listPigeonholes(db, organization.id);
      expect(after.find((hole) => hole.id === urgent.id)?.autonomy).toBe('send');
    });

    it('A-11: the release sweep never rewrites the reserved holes', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });

      await releaseAmi(
        db,
        organization.id,
        { startingAutonomy: 'send' },
        new Date('2026-12-08T12:00:00Z'),
      );

      const after = await listPigeonholes(db, organization.id);
      // Shooed and Needs a human are the product's word that Ami never
      // drafts or sends there; the starting choice applies to the holes
      // Ami works in, never to these two.
      expect(after.find((hole) => hole.nameKey === 'shooed')?.autonomy).toBe('no_reply');
      expect(after.find((hole) => hole.nameKey === 'needs-a-human')?.autonomy).toBe('never');
      // The sweep still reaches the holes Ami works in.
      expect(after.find((hole) => hole.nameKey === 'billing')?.autonomy).toBe('send');
    });
  });

  describe('step navigation (W-6)', () => {
    it('persists a reachable step and refuses one outside the four', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await goToSetupStep(db, { organizationId: organization.id, step: 3 });
      const state = await getSetupState(db, organization.id);
      expect(state?.organization.setupStep).toBe(3);

      await expect(goToSetupStep(db, { organizationId: organization.id, step: 0 })).rejects.toThrow(
        'Setup step out of range: 0',
      );
      await expect(goToSetupStep(db, { organizationId: organization.id, step: 5 })).rejects.toThrow(
        'Setup step out of range: 5',
      );
    });
  });
});
