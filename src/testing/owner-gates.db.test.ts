import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The owner gates over PGlite (the owner-gate rule).
 *
 * First, every protected mutation refuses a member through the real gate
 * and answers with the designed words (B2): the action's own failure
 * result carries NOT_OWNER_REFUSAL, so the member's screen draws the
 * product's sentence in place — never a thrown RoleRefusedError, which
 * crossed the action boundary as a crash screen or a silent no-op (the
 * Dec 10 member walk; the invite form's edge set the contract in
 * f45eb83). The gate is the REAL one end to end: only the session
 * reader and the db handle are replaced (a db test has no cookie), so
 * requireOwnerContext runs its actual composition — workspace context,
 * seat lockout, the real requireRole — through the action's own call site.
 *
 * Second, the deliberate member-accessible edges stay member-accessible:
 * the four OAuth callback routes and Sync now run to completion under a
 * member session, pinning decision 0031 against a later silent gate.
 */
const mocked = vi.hoisted(() => ({
  session: { user: { id: '', email: '' } },
  db: null as Awaited<ReturnType<typeof testDb>>['db'] | null,
}));

vi.mock('@/auth/session', () => ({
  requireAuthSession: () => Promise.resolve(mocked.session),
  readAuthSession: () => Promise.resolve(mocked.session),
}));
vi.mock('@/db', () => ({
  getDb: () => mocked.db,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal()),
  after: vi.fn(),
}));
// The callbacks' provider work is the pins' subject only insofar as the
// routes reach it: the connect completions are scripted doubles, the
// signature verification (buildGmailState/verifyConsentOrigin) stays real.
vi.mock('@/core/connectors/connect', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    completeNotionConnect: vi.fn(async () => ({ ok: true })),
    completeSlackConnect: vi.fn(async () => ({ ok: true })),
    completeGithubConnect: vi.fn(async () => ({ ok: true })),
  };
});
vi.mock('@/core/setup/service', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    completeGmailConsent: vi.fn(async () => ({ ok: true, redirectTo: '/connectors' })),
  };
});
vi.mock('@/env', () => ({
  getEnv: () => ({
    appEnv: 'ci',
    appUrl: 'https://app.trypigeon.test',
    betterAuthSecret: 'test-secret',
  }),
}));

import { testDb } from '@/testing/testDb';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { member, organization, user } from '@/db/schema';
import { RoleRefusedError, requireOwnerContext } from '@/auth/workspace';
import { sendInviteAction } from '@/app/(app)/team/send-invite-action';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';
import {
  connectChatWidgetAction,
  connectGithubAction,
  connectGithubExistingAction,
  connectGmailAction,
  connectGmailWithAddressAction,
  connectNotionAction,
  connectSlackAction,
  connectStripeAction,
  disconnectAction,
  revokeConnectorAction,
  saveStarterPromptsAction,
  saveWidgetSitesAction,
  syncGmailNowAction,
} from '@/app/(app)/connectors/connector-actions';
import {
  addHouseRuleAction,
  pauseAmiAction,
  removeHouseRuleAction,
  resumeAmiAction,
  setAutonomyAction,
} from '@/app/(app)/ami/actions';
import {
  addPigeonholeAction,
  addSuggestedPigeonholeAction,
  editPigeonholeAction,
  renameWorkspaceAction,
} from '@/app/(app)/pigeonhole-settings/actions';
import { GET as gmailCallback } from '@/app/api/connectors/gmail/callback/route';
import { GET as githubCallback } from '@/app/api/connectors/github/callback/route';
import { GET as notionCallback } from '@/app/api/connectors/notion/callback/route';
import { GET as slackCallback } from '@/app/api/connectors/slack/callback/route';
import { buildGmailState } from '@/core/setup/service';

function form(fields: Record<string, string> = {}): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

function callbackRequest(path: string, params: Record<string, string> = {}) {
  const url = new URL(`http://localhost:3000${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return { nextUrl: url } as never;
}

describe('owner gates', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;
  let memberId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    mocked.db = db;

    const orgs = await db
      .insert(organization)
      .values(
        buildOrganization({ id: 'org-gate-test', name: 'Bird Seed', slug: 'bird-seed-gate-test' }),
      )
      .returning();
    organizationId = orgs[0]!.id;
    const inserted = await db
      .insert(user)
      .values([
        buildUser({ id: 'owner-gate-test', email: 'owner@birdseed.example' }),
        buildUser({ id: 'member-gate-test', email: 'member@birdseed.example' }),
      ])
      .returning();
    memberId = inserted[1]!.id;
    await db
      .insert(member)
      .values([
        buildMember({ organizationId, userId: 'owner-gate-test', role: 'owner' }),
        buildMember({ organizationId, userId: memberId, role: 'member' }),
      ]);
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(() => {
    // Every test in this file acts as the member (both gate halves): the
    // gate must refuse the mutations and wave the deliberate exceptions.
    mocked.session = { user: { id: memberId, email: 'member@birdseed.example' } };
  });

  describe('protected mutations refuse a member with the designed words (B2)', () => {
    const cases: Record<string, () => Promise<unknown>> = {
      // Connectors: every connect, disconnect, revoke and settings write.
      connectGmailAction: () => connectGmailAction(),
      connectGmailWithAddressAction: () =>
        connectGmailWithAddressAction(null, form({ address: 'support@birdseed.example' })),
      connectSlackAction: () => connectSlackAction(),
      connectStripeAction: () => connectStripeAction(null, form({ key: 'rk_test_1' })),
      connectNotionAction: () => connectNotionAction(),
      connectGithubAction: () => connectGithubAction(),
      connectGithubExistingAction: () => connectGithubExistingAction(),
      connectChatWidgetAction: () => connectChatWidgetAction(),
      disconnectAction: () => disconnectAction(form({ kind: 'gmail' })),
      saveWidgetSitesAction: () => saveWidgetSitesAction(null, form({ sites: 'a.example' })),
      saveStarterPromptsAction: () => saveStarterPromptsAction(null, form({ prompts: 'hi' })),
      revokeConnectorAction: () => revokeConnectorAction(form({ kind: 'gmail' })),
      // Ami: house rules, pause/resume, autonomy.
      addHouseRuleAction: () => addHouseRuleAction('Reply within one business day.'),
      removeHouseRuleAction: () => removeHouseRuleAction('rule-1'),
      pauseAmiAction: () => pauseAmiAction(),
      resumeAmiAction: () => resumeAmiAction(),
      setAutonomyAction: () => setAutonomyAction('hole-1', 'draft_only'),
      // Pigeonhole and workspace settings.
      addPigeonholeAction: () =>
        addPigeonholeAction({ name: 'Billing', description: 'Money', goesTo: null }),
      editPigeonholeAction: () =>
        editPigeonholeAction({
          pigeonholeId: 'hole-1',
          name: 'Billing',
          description: 'Money',
          goesTo: null,
        }),
      renameWorkspaceAction: () => renameWorkspaceAction('Fieldnote Studio'),
      addSuggestedPigeonholeAction: () => addSuggestedPigeonholeAction(),
    };

    for (const [name, call] of Object.entries(cases)) {
      it(`${name} refuses a member through the real gate with the designed words`, async () => {
        // The refusal is the action's own failure result (B2), not a throw:
        // the edge caught the gate's RoleRefusedError and answered with the
        // service's sentence, so the screen draws it in place.
        const result = await call();
        expect(result).toEqual({ ok: false, error: NOT_OWNER_REFUSAL });
      });
    }

    // The invite form is a useActionState edge: its refusal is the form's
    // error state (B2), not a throw — a thrown gate error crashes the
    // member's page into the error boundary (the Dec 10 member-walk
    // finding). The gate itself is the same real requireOwnerContext.
    it('sendInviteAction refuses a member with the designed words in the form state', async () => {
      const state = await sendInviteAction(undefined, form({ email: 'x@birdseed.example' }));
      expect(state.tone).toBe('error');
      expect(state.message).toBe(NOT_OWNER_REFUSAL);
      expect(state.email).toBe('x@birdseed.example');
    });

    it('requireOwnerContext lets the owner through and refuses the member', async () => {
      mocked.session = { user: { id: 'owner-gate-test', email: 'owner@birdseed.example' } };
      const context = await requireOwnerContext();
      expect(context.member.role).toBe('owner');
      expect(context.userId).toBe('owner-gate-test');

      mocked.session = { user: { id: memberId, email: 'member@birdseed.example' } };
      await expect(requireOwnerContext()).rejects.toBeInstanceOf(RoleRefusedError);
    });
  });

  describe('the deliberate member-accessible edges stay open (decision 0031)', () => {
    it('syncGmailNowAction runs for a member', async () => {
      // No gmail connector row in this workspace: the sync is a no-op with
      // stored: 0 — the point is the action RAN, where a gate would throw.
      const result = await syncGmailNowAction();
      expect(result).toEqual({ ok: true, data: { stored: 0 } });
    });

    it('the notion callback completes for a member session', async () => {
      const response = (await notionCallback(
        callbackRequest('/api/connectors/notion/callback', { state: 's', code: 'c' }),
      )) as Response;
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toContain('connect=notion-connected');
    });

    it('the github callback completes for a member session', async () => {
      const response = (await githubCallback(
        callbackRequest('/api/connectors/github/callback', {
          installation_id: '123',
          state: 's',
          code: 'c',
        }),
      )) as Response;
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toContain('connect=github-connected');
    });

    it('the slack callback completes for a member session', async () => {
      const response = (await slackCallback(
        callbackRequest('/api/connectors/slack/callback', { state: 's', code: 'c' }),
      )) as Response;
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toContain('connect=slack-connected');
    });

    it('the gmail callback completes for a member session', async () => {
      // The state is signed with the mocked env's secret and carries the
      // connectors origin, so the route's own verification passes.
      const state = buildGmailState(
        organizationId,
        'support@birdseed.example',
        'test-secret',
        'n1',
        {
          connectors: true,
        },
      );
      const response = (await gmailCallback(
        callbackRequest('/api/connectors/gmail/callback', { state, code: 'c' }),
      )) as Response;
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toContain('/connectors');
    });
  });
});
