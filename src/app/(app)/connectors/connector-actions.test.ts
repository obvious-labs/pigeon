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
    requireWritableSeat: vi.fn(),
  };
});
vi.mock('@/core/connectors/page', () => ({
  loadSupportAddress: async () => 'support@birdseed.example',
}));
vi.mock('@/core/setup/service', () => ({
  // the cached wrapper in @/auth/workspace imports this binding at module
  // scope, so the factory must define it even though these tests never call it
  ensureWorkspaceForUser: vi.fn(),
  startGmailConsent: async () => ({
    ok: true,
    url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=gmail&state=consent-state',
  }),
}));
vi.mock('@/env', () => ({ getEnv: vi.fn() }));

import { getEnv } from '@/env';
import { SeatLockedError, requireWritableSeat, requireWorkspaceContext } from '@/auth/workspace';
import {
  connectChatWidgetAction,
  connectGithubAction,
  connectGmailAction,
  connectNotionAction,
  connectSlackAction,
  connectStripeAction,
  disconnectAction,
  revokeConnectorAction,
  saveStarterPromptsAction,
  saveWidgetSitesAction,
} from './connector-actions';

const ownerContext = {
  db: {},
  organizationId: 'org-1',
  userId: 'user-1',
  member: { role: 'owner' },
} as unknown as Parameters<typeof requireWritableSeat>[0];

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
    vi.mocked(requireWorkspaceContext).mockResolvedValue(ownerContext);
    vi.mocked(requireWritableSeat).mockResolvedValue(undefined);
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

describe('every connector action refuses a locked-out seat (OD10-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireWorkspaceContext).mockResolvedValue(ownerContext);
    // Locked out: the gate refuses before any core call or provider seam.
    vi.mocked(requireWritableSeat).mockRejectedValue(new SeatLockedError());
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
      expect(requireWritableSeat).toHaveBeenCalledTimes(1);
      expect(requireWritableSeat).toHaveBeenCalledWith(ownerContext);
    });
  }
});
