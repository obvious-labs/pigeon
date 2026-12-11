/**
 * The connect actions' redirect contract (W-56 regression): the client reads
 * `result.url` at the ActionResult envelope's top level and navigates there.
 * PR #143 nested the URLs in `actionOk`'s data slot instead, so the client
 * saw no `result.url` and the GitHub dialog silently reloaded — an empty 200
 * with no navigation and no minted state. These tests pin the envelope: a
 * connect start that wants the browser to navigate returns its URL at the
 * top level, never inside `data`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requireWorkspaceContext: vi.fn(),
    requireOwnerContext: vi.fn(),
  };
});
vi.mock('@/core/connectors/page', () => ({
  loadSupportAddress: vi.fn(async () => 'support@birdseed.example'),
}));
vi.mock('@/core/setup/service', () => ({
  // the cached wrapper in @/auth/workspace imports this binding at module
  // scope, so the factory must define it even though these tests never call it
  ensureWorkspaceForUser: vi.fn(),
  startGmailConsent: vi.fn(async () => ({
    ok: true,
    url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=gmail&state=consent-state',
  })),
}));
vi.mock('@/env', () => ({ getEnv: vi.fn() }));

import { getEnv } from '@/env';
import {
  SeatLockedError,
  RoleRefusedError,
  requireOwnerContext,
  requireWorkspaceContext,
  type WorkspaceContext,
} from '@/auth/workspace';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';
import { startGmailConsent } from '@/core/setup/service';
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/core/gmail-sync/service', () => ({ syncGmailWorkspace: vi.fn() }));
vi.mock('@/core/jobs/kicks', () => ({ runSendKick: vi.fn(), runIntakeKicks: vi.fn() }));

import { after } from 'next/server';
import { syncGmailWorkspace } from '@/core/gmail-sync/service';
import { SYNC_NOW_ERROR } from '@/core/connectors/copy';
import {
  connectChatWidgetAction,
  connectGithubAction,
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
} from './connector-actions';

const ownerContext = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'owner' },
} as unknown as WorkspaceContext;

vi.mocked(getEnv).mockReturnValue({
  appEnv: 'production',
  appUrl: 'https://trypigeon.app',
  betterAuthSecret: 'test-secret',
  githubAppSlug: 'pigeon-github-connector',
  slackClientId: 'slack-client-1',
} as never);

describe('connect actions carry their redirect URL at the envelope top level (W-56)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The existing URL-envelope tests run the gated path: the seat gate
    // allows the owner's context through.
    vi.mocked(requireOwnerContext).mockResolvedValue(ownerContext);
    vi.mocked(getEnv).mockReturnValue({
      appEnv: 'production',
      appUrl: 'https://trypigeon.app',
      betterAuthSecret: 'test-secret',
      githubAppSlug: 'pigeon-github-connector',
      slackClientId: 'slack-client-1',
    } as never);
  });

  it('connectGithubAction returns the install URL for the current slug at the top level', async () => {
    const result = await connectGithubAction();
    if (!result.ok) throw new Error(`action failed: ${result.error}`);
    const { url } = result;
    if (!url) throw new Error('no redirect url at the envelope top level');
    expect(url).toMatch(
      /^https:\/\/github\.com\/apps\/pigeon-github-connector\/installations\/new\?state=/,
    );
    // The state must be minted and travel only in the URL, never in data.
    const state = new URL(url).searchParams.get('state');
    expect(state).toBeTruthy();
    expect(result.data).toEqual({});
  });

  it('connectGmailAction returns the consent URL at the top level', async () => {
    const result = await connectGmailAction();
    if (!result.ok) throw new Error(`action failed: ${result.error}`);
    expect(result.url).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(result.data).toEqual({});
  });

  it('connectSlackAction returns the OAuth authorize URL at the top level', async () => {
    const result = await connectSlackAction();
    if (!result.ok) throw new Error(`action failed: ${result.error}`);
    const { url } = result;
    if (!url) throw new Error('no redirect url at the envelope top level');
    expect(url).toMatch(/^https:\/\/slack\.com\/oauth\/v2\/authorize\?/);
    expect(new URL(url).searchParams.get('state')).toBeTruthy();
    expect(result.data).toEqual({});
  });

  it('connectGithubAction surfaces a plain-language refusal when unconfigured, never a silent ok', async () => {
    vi.mocked(getEnv).mockReturnValue({
      appEnv: 'production',
      appUrl: 'https://trypigeon.app',
      betterAuthSecret: 'test-secret',
      // No slug: nothing to send the workspace to.
    } as never);
    const result = await connectGithubAction();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('GitHub is not configured');
  });
});

describe('the Gmail connect refusals are logged and the missing address is survivable in place', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireOwnerContext).mockResolvedValue(ownerContext);
    vi.mocked(getEnv).mockReturnValue({
      appEnv: 'production',
      appUrl: 'https://trypigeon.app',
      betterAuthSecret: 'test-secret',
      googleClientId: 'client-id',
      googleClientSecret: 'client-secret',
    } as never);
  });

  it('connectGmailAction without a support address refuses with the replay pointer and logs one warning with the workspace id', async () => {
    const { loadSupportAddress } = await import('@/core/connectors/page');
    vi.mocked(loadSupportAddress).mockResolvedValue('');
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await connectGmailAction();
      expect(result.ok).toBe(false);
      if (!result.ok) {
        // The refusal names the path (account menu, then Replay setup),
        // never a dead end without a destination.
        expect(result.error).toContain('Replay setup');
      }
      // The handled refusal leaves one warning with the workspace id.
      expect(warned).toHaveBeenCalledTimes(1);
      expect(warned.mock.calls[0]?.[0]).toContain('event=gmail_connect');
      expect(warned.mock.calls[0]?.[0]).toContain('reason=missing_support_address');
      expect(warned.mock.calls[0]?.[0]).toContain('org=org-1');
    } finally {
      warned.mockRestore();
    }
  });

  it('connectGmailWithAddressAction starts the consent with the typed address', async () => {
    const formData = new FormData();
    formData.set('address', 'support@birdseed.example');
    const result = await connectGmailWithAddressAction(null, formData);
    if (!result.ok) throw new Error(`action failed: ${result.error}`);
    expect(result.url).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(startGmailConsent).toHaveBeenCalledWith(
      ownerContext.db,
      expect.objectContaining({
        organizationId: 'org-1',
        supportAddress: 'support@birdseed.example',
      }),
    );
  });

  it('connectGmailWithAddressAction refuses a malformed address with the step-1 sentence and logs it, never the address', async () => {
    const formData = new FormData();
    formData.set('address', 'not-an-email');
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await connectGmailWithAddressAction(null, formData);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe('Enter an email address, like name@example.com');
      }
      expect(warned).toHaveBeenCalledTimes(1);
      expect(warned.mock.calls[0]?.[0]).toContain('reason=invalid_address');
      // Privacy: the malformed input must not ride the log line.
      expect(warned.mock.calls[0]?.[0]).not.toContain('not-an-email');
    } finally {
      warned.mockRestore();
    }
  });

  it('connectGmailWithAddressAction surfaces a consent-start refusal through the field error and logs it', async () => {
    vi.mocked(startGmailConsent).mockResolvedValueOnce({
      ok: false,
      error: 'Google sign-in is not configured in this environment.',
    });
    const formData = new FormData();
    formData.set('address', 'support@birdseed.example');
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await connectGmailWithAddressAction(null, formData);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain('not configured');
      expect(warned).toHaveBeenCalledTimes(1);
      expect(warned.mock.calls[0]?.[0]).toContain('reason=consent_start_refused');
    } finally {
      warned.mockRestore();
    }
  });
});

describe('every connector action refuses a locked-out seat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Locked out: the owner gate refuses before any core call or provider seam.
    vi.mocked(requireOwnerContext).mockRejectedValue(new SeatLockedError());
  });

  const form = (fields: Record<string, string>): FormData => {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, value);
    return formData;
  };

  const cases: Record<string, () => Promise<unknown>> = {
    connectGmailAction: () => connectGmailAction(),
    connectSlackAction: () => connectSlackAction(),
    connectStripeAction: () => connectStripeAction(null, form({ key: 'sk_test_x' })),
    connectNotionAction: () => connectNotionAction(),
    connectGithubAction: () => connectGithubAction(),
    connectChatWidgetAction: () => connectChatWidgetAction(),
    disconnectAction: () => disconnectAction(form({ kind: 'gmail' })),
    saveWidgetSitesAction: () => saveWidgetSitesAction(null, form({ sites: '' })),
    saveStarterPromptsAction: () => saveStarterPromptsAction(null, form({ prompts: '' })),
    revokeConnectorAction: () => revokeConnectorAction(form({ kind: 'gmail' })),
  };

  for (const [name, call] of Object.entries(cases)) {
    it(`${name} refuses with the seat-locked error before any domain call`, async () => {
      await expect(call()).rejects.toBeInstanceOf(SeatLockedError);
      expect(requireOwnerContext).toHaveBeenCalledTimes(1);
    });
  }
});

/**
 * Q-5 drift, found by the Stripe checker walk (reproduced twice on deployed
 * main): submitting the Connect Stripe dialog with an empty field used to
 * say "Paste the Stripe secret key" — but the dialog asks for a RESTRICTED
 * key (label: "Restricted key", hint: "Use a key starting rk_test_") and
 * refuses secret keys outright. The empty-field refusal must use the
 * dialog's own words, in the house error pattern: what happened, nothing
 * lost, the one thing to do.
 */
describe('the Connect Stripe empty-field refusal names the restricted key (Q-5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireOwnerContext).mockResolvedValue(ownerContext);
  });

  const emptyFieldForm = (): FormData => {
    const formData = new FormData();
    formData.set('key', '');
    return formData;
  };

  it('connectStripeAction refuses an empty field with the dialog\u2019s restricted-key words', async () => {
    const result = await connectStripeAction(null, emptyFieldForm());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // The exact words, pinned: the field label's term (restricted key)
      // and the helper hint's phrasing (starting rk_test_), never "secret key".
      expect(result.error).toBe(
        'Nothing was pasted yet. Nothing is saved. Paste a restricted key starting rk_test_, then try again.',
      );
    }
  });

  it('connectStripeAction refuses a missing field the same way', async () => {
    const result = await connectStripeAction(null, new FormData());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        'Nothing was pasted yet. Nothing is saved. Paste a restricted key starting rk_test_, then try again.',
      );
    }
  });
});

describe('syncGmailNowAction', () => {
  beforeEach(() => {
    vi.mocked(requireWorkspaceContext).mockResolvedValue(ownerContext);
  });

  it('syncs the workspace and reports the stored count', async () => {
    vi.mocked(syncGmailWorkspace).mockResolvedValue({
      listed: 3,
      stored: 2,
      skipped: 1,
      initialized: false,
    });
    const result = await syncGmailNowAction();
    expect(result).toEqual({ ok: true, data: { stored: 2 } });
    expect(syncGmailWorkspace).toHaveBeenCalledWith(ownerContext.db, 'org-1');
  });

  it('kicks the send sweep off the request', async () => {
    vi.mocked(syncGmailWorkspace).mockResolvedValue({
      listed: 0,
      stored: 0,
      skipped: 0,
      initialized: false,
    });
    await syncGmailNowAction();
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('refuses with the plain words and logs when the sync fails', async () => {
    vi.mocked(syncGmailWorkspace).mockRejectedValue(new Error('gmail down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await syncGmailNowAction();
    expect(result).toEqual({ ok: false, error: SYNC_NOW_ERROR });
    errorSpy.mockRestore();
  });
});

describe('disconnectAction draws the not-owner refusal in place (B2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireOwnerContext).mockRejectedValue(new RoleRefusedError('user-2', 'owner'));
  });

  it('answers a member with the designed words, never a throw', async () => {
    // B2: the thrown RoleRefusedError used to crash the member's page into
    // the error boundary. The edge answers with the team service's sentence
    // as the action's own failure result; the dialog draws it in place.
    const formData = new FormData();
    formData.set('kind', 'gmail');
    const result = await disconnectAction(formData);
    expect(result).toEqual({ ok: false, error: NOT_OWNER_REFUSAL });
  });
});
