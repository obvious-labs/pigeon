import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/env';
import { createAmiModel } from './ami';
import { createChatWidgetConnector } from './chatwidget';
import { AdapterNotImplementedError } from './errors';
import { createGithubConnector } from './github';
import { createGmailConnector } from './gmail';
import { createNotionConnector } from './notion';
import { resolveAdapterMode } from './modes';
import { createSlackConnector } from './slack';
import { createStripeConnector } from './stripe';
import { createGmailDouble } from '@/test-support/gmail-double';

describe('resolveAdapterMode', () => {
  it('maps the environment matrix onto adapter modes', () => {
    expect(resolveAdapterMode({ appEnv: 'ci' })).toBe('emulated');
    expect(resolveAdapterMode({ appEnv: 'sandbox' })).toBe('emulated');
    expect(resolveAdapterMode({ appEnv: 'preview' })).toBe('development');
    expect(resolveAdapterMode({ appEnv: 'production' })).toBe('production');
  });

  it('derives the mode from a raw environment the way src/env.ts parses it', () => {
    expect(resolveAdapterMode(parseEnv({ VITEST: 'true' }))).toBe('emulated');
    expect(resolveAdapterMode(parseEnv({ VERCEL_ENV: 'development' }))).toBe('emulated');
    expect(
      resolveAdapterMode(
        parseEnv({
          VERCEL_ENV: 'preview',
          BETTER_AUTH_SECRET: 's3cret',
          RESEND_API_KEY: 're_abc123',
          GOOGLE_OAUTH_CLIENT_ID: 'id',
          GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
        }),
      ),
    ).toBe('development');
    expect(
      resolveAdapterMode(
        parseEnv({
          VERCEL_ENV: 'production',
          DATABASE_URL: 'postgres://db/pigeon',
          BETTER_AUTH_SECRET: 's3cret',
          RESEND_API_KEY: 're_abc123',
          GOOGLE_OAUTH_CLIENT_ID: 'id',
          GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
        }),
      ),
    ).toBe('production');
  });
});

describe('adapter factories', () => {
  const providers = [
    ['the Ami model', createAmiModel],
    ['Gmail', createGmailConnector],
    ['Slack', createSlackConnector],
    ['Stripe', createStripeConnector],
    ['Notion', createNotionConnector],
    ['GitHub', createGithubConnector],
    ['the chat widget', createChatWidgetConnector],
  ] as const;

  for (const [provider, create] of providers) {
    it(`refuses to fake a real ${provider} outside emulated mode`, () => {
      expect(() => create('development')).toThrow(AdapterNotImplementedError);
      expect(() => create('production')).toThrow(AdapterNotImplementedError);
      expect(() => create('development')).toThrow(/decision 0008/);
    });

    it(`serves the emulated ${provider} by default in CI and sandboxes`, async () => {
      const adapter = create('emulated');
      expect(adapter).toBeDefined();
      void adapter;
    });
  }

  it('serves the injected double when one is passed for emulated mode', () => {
    const double = createGmailDouble();
    expect(createGmailConnector('emulated', double)).toBe(double);
  });
});
