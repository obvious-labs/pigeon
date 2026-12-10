/**
 * The Slack app manifest's drift test (OD12-D1, criterion OD12-7): the
 * manifest at scripts/slack-app-manifest.json is the reviewed, versioned
 * copy of the registered pigeon-sev1138 app, while the connect flow in
 * src is what actually runs. These tests fail whenever the two part ways
 * — a scope added to one and not the other, an endpoint moved, a route
 * file renamed — so the reviewed copy never goes stale silently. Slack's
 * dashboard remains the runtime source of truth; the checker's live walk
 * (OD12-7's verifying test) compares the file against the dashboard.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { buildSlackInstallUrl, SLACK_SCOPES } from '@/integrations/slack/real';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(repoRoot, 'scripts/slack-app-manifest.json');

/** The production deployment the registered app points at (decision 0009). */
const PRODUCTION_ORIGIN = 'https://trypigeon.app';
const EVENTS_PATH = '/api/integrations/slack/events';
const CALLBACK_PATH = '/api/connectors/slack/callback';

const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));

describe('scripts/slack-app-manifest.json (OD12-D1)', () => {
  it('parses as JSON and carries the app shape', () => {
    expect(manifest).toMatchObject({
      display_information: { name: expect.any(String) },
      oauth_config: {
        redirect_urls: expect.any(Array),
        scopes: { bot: expect.any(Array) },
      },
      settings: {
        event_subscriptions: { request_url: expect.any(String) },
      },
    });
  });

  it('lists exactly the bot scopes the connect flow requests', () => {
    const scopes = (manifest as { oauth_config: { scopes: { bot: string[] } } }).oauth_config.scopes
      .bot;
    expect(scopes).toHaveLength(6);
    expect(scopes).toEqual([...SLACK_SCOPES]);
  });

  it('requests the authorize URL with the same scopes and redirect as the manifest', () => {
    // buildSlackInstallUrl is the connect flow's only scope/redirect writer
    // (startSlackConnect feeds it the deployment's callback URL); a manifest
    // scope it does not ask for, or a redirect it does not use, is drift.
    const installUrl = new URL(
      buildSlackInstallUrl(
        { clientId: '1234.test', clientSecret: '' },
        { state: 's', redirectUri: `${PRODUCTION_ORIGIN}${CALLBACK_PATH}` },
      ),
    );
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      oauth_config: { redirect_urls: string[]; scopes: { bot: string[] } };
    };
    expect(installUrl.searchParams.get('scope')).toBe(manifest.oauth_config.scopes.bot.join(','));
    expect(installUrl.searchParams.get('redirect_uri')).toBe(
      manifest.oauth_config.redirect_urls[0],
    );
    expect(manifest.oauth_config.redirect_urls).toEqual([`${PRODUCTION_ORIGIN}${CALLBACK_PATH}`]);
  });

  it('points the Request URL and redirect at routes that exist in src', () => {
    const settings = (
      manifest as {
        settings: { event_subscriptions: { request_url: string } };
      }
    ).settings;
    expect(settings.event_subscriptions.request_url).toBe(`${PRODUCTION_ORIGIN}${EVENTS_PATH}`);
    // The endpoints are only load-bearing while the handlers exist: a
    // renamed or removed route is drift the manifest must not outlive.
    expect(existsSync(resolve(repoRoot, 'src/app/api/integrations/slack/events/route.ts'))).toBe(
      true,
    );
    expect(existsSync(resolve(repoRoot, 'src/app/api/connectors/slack/callback/route.ts'))).toBe(
      true,
    );
  });
});
