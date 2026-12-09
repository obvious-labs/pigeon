import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  completeGmailConsent,
  ensureWorkspaceForUser,
  getSetupState,
  goToSetupStep,
  isSetupIncomplete,
  releaseAmi,
  runSetupRead,
  setAutonomy,
  startGmailConsent,
} from './service';
import { SUPPORT_ADDRESS_ERROR } from './validation';
import { MISSING_CONSENT_TOKEN_ERROR, NO_MAILBOX_ERROR } from './service';
import { buildGmailState } from '@/integrations/gmail/oauth';
import {
  getConnector,
  listOrganizationsForUser,
  listPigeonholes,
  upsertConnector,
} from '@/data-access/setup';
import { buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { user } from '@/db/schema';
import { createAmiDouble } from '@/test-support/ami-double';
import { createGmailDouble } from '@/test-support/gmail-double';
import { createSignupAlertDouble } from '@/test-support/signup-alert-double';

/**
 * The setup domain over PGlite, with the scripted Gmail and Ami doubles
 * (decision 0008's emulated mode): workspace creation on first sign-in
 * (W-5), the consent round-trip (W-7), Ami's first read (W-8), the leash
 * and release (W-9), and the setup-incomplete check behind W-10's redirect.
 */

const EMULATED_ENV = { appEnv: 'ci' as const, appUrl: 'https://app.trypigeon.test' };
const REAL_ENV = {
  appEnv: 'production' as const,
  appUrl: 'https://app.trypigeon.test',
  googleClientId: 'client-id',
  googleClientSecret: 'client-secret',
  betterAuthSecret: 'test-secret',
};

describe('setup service over PGlite with the scripted doubles', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let userId: string;

  beforeEach(async () => {
    const opened = await testDb();
    db = opened.db;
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

    it('persists the address and hands back the local callback in emulated mode', async () => {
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
      expect(
        result.ok && result.url.startsWith('/api/connectors/gmail/callback?state=emulated'),
      ).toBe(true);

      const after = await getSetupState(db, organization.id);
      expect(after?.organization.supportAddress).toBe('support@acme.example');
    });

    it('records the connection with read-and-send scopes and stays on step 1', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await completeGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: 'emulated',
      });
      expect(result.ok).toBe(true);

      const gmail = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
      expect(gmail?.state).toBe('connected');
      expect(gmail?.scopes).toBe('read,send');

      const after = await getSetupState(db, organization.id);
      // The past-mail choice's Continue advances; consent only connects.
      expect(after?.organization.setupStep).toBe(1);
      expect(after?.gmail?.state).toBe('connected');
    });

    it('refuses a forged or expired state in real mode with a sentence', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      const result = await completeGmailConsent(db, {
        env: REAL_ENV,
        organizationId: organization.id,
        code: 'real-code',
        state: 'forged.state.0.sig',
      });
      expect(result.ok).toBe(false);
      expect(result.redirectTo).toBe('/onboarding?step=1');
      expect(result.error).toBeTypeOf('string');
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
      await startGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
      });
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        googleTokenFetch({
          access_token: 'at-1',
          id_token: fakeIdToken('ops@workspace.example'),
        }),
      );
      try {
        const result = await completeGmailConsent(db, {
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          // A well-formed state: the refusal must come from the account
          // check, not the state check.
          state: buildGmailState(organization.id, REAL_ENV.betterAuthSecret, 'nonce-1'),
        });
        expect(result.ok).toBe(false);
        expect(result.error).toContain('ops@workspace.example');
        expect(result.error).toContain('support@acme.example');
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('refuses a consent whose account Google never reported and stores nothing', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await startGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        supportAddress: 'support@acme.example',
      });
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(googleTokenFetch({ access_token: 'at-1' }));
      try {
        const result = await completeGmailConsent(db, {
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(organization.id, REAL_ENV.betterAuthSecret, 'nonce-1'),
        });
        expect(result.ok).toBe(false);
        expect(result.error).toContain('support@acme.example');
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored).toBeUndefined();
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
          env: REAL_ENV,
          organizationId: organization.id,
          code: 'real-code',
          state: buildGmailState(organization.id, REAL_ENV.betterAuthSecret, 'nonce-1'),
        });
        expect(result.ok).toBe(true);
        const stored = await getConnector(db, { organizationId: organization.id, kind: 'gmail' });
        expect(stored?.state).toBe('connected');
        expect(stored?.externalAccount).toBe('support@acme.example');
        expect(stored?.accessToken).toBe('at-1');
        // The discarded refresh token (2026-12-09): the access token dies in
        // about an hour, so the long-lived credential must be stored too.
        expect(stored?.refreshToken).toBe('rt-1');
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });

  describe('step 2: Ami reads the recent mail (W-8)', () => {
    it('sorts the scripted inbox through the Ami double and tallies by name', async () => {
      const organization = await ensureWorkspaceForUser(db, {
        id: userId,
        email: 'ops@acme.example',
      });
      await completeGmailConsent(db, {
        env: EMULATED_ENV,
        organizationId: organization.id,
        code: 'emulated',
        state: 'emulated',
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
      // the catch. The read returns the refusal as a sentence.
      const result = await runSetupRead(db, { env: REAL_ENV, organizationId: organization.id });
      expect('error' in result && typeof result.error === 'string').toBe(true);
      expect('notConnected' in result).toBe(false);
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
