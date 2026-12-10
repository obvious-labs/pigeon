import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/env';
import { createAmiModel } from './ami';
import { createChatWidgetConnector } from './chatwidget';
import { AdapterNotImplementedError, CredentialModeError } from './errors';
import { createGithubConnector } from './github';
import { createGmailConnector } from './gmail';
import { createNotionConnector } from './notion';
import { resolveAdapterMode, isDeployedEnv } from './modes';
import { createSlackConnector } from './slack';
import { createStripeConnector } from './stripe';
import { createGmailDouble } from '@/emulated/gmail-double';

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
    const credentialEncryptionKeys = `1:${Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64')}`;
    expect(
      resolveAdapterMode(
        parseEnv({
          VERCEL_ENV: 'preview',
          BETTER_AUTH_SECRET: 's3cret',
          RESEND_API_KEY: 're_abc123',
          CREDENTIAL_ENCRYPTION_KEYS: credentialEncryptionKeys,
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
          CREDENTIAL_ENCRYPTION_KEYS: credentialEncryptionKeys,
          GOOGLE_OAUTH_CLIENT_ID: 'id',
          GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
        }),
      ),
    ).toBe('production');
  });
});

describe('isDeployedEnv (OD-8, decision 0016)', () => {
  it('treats preview and production as deployed; CI and sandbox are not', () => {
    expect(isDeployedEnv('preview')).toBe(true);
    expect(isDeployedEnv('production')).toBe(true);
    expect(isDeployedEnv('ci')).toBe(false);
    expect(isDeployedEnv('sandbox')).toBe(false);
  });
});

describe('adapter factories', () => {
  // Two connectors still have no real implementation: they refuse real
  // modes outright. Gmail, Stripe, the Ami model and Notion have real
  // adapters (decision 0008's connection packages; Notion's per decision
  // 0018) — theirs is a credentials contract: they refuse to run in a real
  // mode without the credential that mode needs, never falling back to the
  // emulated double. Stripe's real adapter answers real modes too, and
  // refuses a live account at connect time with the W-54 sentence (tested
  // against the service in the DB suite). GitHub's real adapter rides the
  // workspace's stored installation id the same way.
  const notImplemented = [
    ['Slack', createSlackConnector],
    ['the chat widget', createChatWidgetConnector],
  ] as const;

  for (const [provider, create] of notImplemented) {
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

  it('serves the real Stripe adapter in a real mode (W-54: test mode only, ever)', () => {
    expect(createStripeConnector('development')).toBeDefined();
    expect(createStripeConnector('production')).toBeDefined();
    const adapter = createStripeConnector('emulated');
    expect(adapter).toBeDefined();
    void adapter;
  });

  it('refuses a real Gmail without the consent token the callback stored', () => {
    expect(() => createGmailConnector('development')).toThrow(CredentialModeError);
    expect(() => createGmailConnector('production')).toThrow(
      /consent token the connector callback stored/,
    );
  });

  it('drives the real Gmail adapter from the stored consent token', () => {
    const adapter = createGmailConnector('development', undefined, { accessToken: 'token' });
    expect(adapter).toBeDefined();
    void adapter;
  });

  it('drives the real Notion adapter from the stored OAuth token (decision 0019)', () => {
    const adapter = createNotionConnector('production', undefined, { accessToken: 'token' });
    expect(adapter).toBeDefined();
    void adapter;
  });

  it('refuses a real Notion without the OAuth token the callback stored', () => {
    expect(() => createNotionConnector('production')).toThrow(CredentialModeError);
    expect(() => createNotionConnector('development')).toThrow(/token the callback stored/);
  });

  it('refuses a real GitHub without the workspace connection the callback stored', () => {
    expect(() => createGithubConnector('development')).toThrow(CredentialModeError);
    expect(() => createGithubConnector('production')).toThrow(
      /workspace connection the callback stored/,
    );
  });

  it('refuses a real GitHub without the App credentials the environment holds', () => {
    expect(() => createGithubConnector('production', undefined, { installationId: '123' })).toThrow(
      /GITHUB_APP_ID/,
    );
  });

  it('drives the real GitHub adapter from the stored installation id', () => {
    const adapter = createGithubConnector('production', undefined, {
      installationId: '123',
      appId: '5894196',
      privateKey: 'key',
    });
    expect(adapter).toBeDefined();
    void adapter;
  });

  it('builds a real Ami model with no credentials at all: the OIDC fallback and default model cover both (DB-6, D-07)', () => {
    // The work order's revision: the adapter is a hand-rolled fetch, so a
    // fork deploys without AI_GATEWAY_API_KEY and rides Vercel OIDC; the
    // model id defaults (AI_GATEWAY_MODEL stays the only AI setting).
    expect(() => createAmiModel('development')).not.toThrow();
    expect(() => createAmiModel('production')).not.toThrow();
    expect(() =>
      createAmiModel('production', undefined, { apiKey: 'key', model: undefined }),
    ).not.toThrow();
  });

  it('drives the real Ami model from the gateway configuration', () => {
    const adapter = createAmiModel('production', undefined, { apiKey: 'key', model: 'model' });
    expect(adapter).toBeDefined();
    void adapter;
  });

  it('serves the injected double when one is passed for emulated mode', () => {
    const double = createGmailDouble();
    expect(createGmailConnector('emulated', double)).toBe(double);
  });
});
