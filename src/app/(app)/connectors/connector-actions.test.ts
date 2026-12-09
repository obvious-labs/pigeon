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
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'owner' },
  }),
}));
vi.mock('@/core/connectors/page', () => ({
  loadSupportAddress: async () => 'support@birdseed.example',
}));
vi.mock('@/core/setup/service', () => ({
  startGmailConsent: async () => ({
    ok: true,
    url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=gmail&state=consent-state',
  }),
}));
vi.mock('@/env', () => ({ getEnv: vi.fn() }));

import { getEnv } from '@/env';
import { connectGithubAction, connectGmailAction, connectSlackAction } from './connector-actions';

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
