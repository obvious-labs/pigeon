import { describe, expect, it } from 'vitest';

import { createEmailConnector } from './index';
import { EnvError } from '@/env';
import type { EmailConnector } from './types';

describe('the email adapter', () => {
  it('records sends in the emulated outbox', async () => {
    const connector = createEmailConnector('emulated');
    const result = await connector.send({
      from: 'Pigeon <hello@trypigeon.app>',
      to: 'nell@acme.example',
      subject: 'Your sign-in link for Pigeon',
      html: '<p>Press the button to sign in.</p>',
      text: 'Press the button to sign in.',
    });
    expect(result.ok).toBe(true);
    expect(result.id).toBe('email-1');
  });

  it('threads replies through inReplyTo', async () => {
    const connector = createEmailConnector('emulated');
    await connector.send({
      from: 'Ami at Bird Seed <support@birdseed.example>',
      to: 'nell@acme.example',
      subject: 'Re: Contract terms',
      html: '<p>Hi Nell,</p>',
      text: 'Hi Nell,',
      inReplyTo: '<original@birdseed.example>',
    });
    if (!('outbox' in connector)) throw new Error('emulated connector lost its outbox');
    const outbox = connector.outbox as readonly { inReplyTo?: string }[];
    expect(outbox[0]?.inReplyTo).toBe('<original@birdseed.example>');
  });

  it('accepts a caller-provided emulated connector', async () => {
    const scripted: EmailConnector = {
      send: async () => ({ ok: true, id: 'scripted', sentAt: '2026-12-08T00:00:00.000Z' }),
    };
    const connector = createEmailConnector('emulated', scripted);
    const result = await connector.send({
      from: 'Pigeon <hello@trypigeon.app>',
      to: 'nell@acme.example',
      subject: 'Hello',
      html: '<p>Hello</p>',
      text: 'Hello',
    });
    expect(result.id).toBe('scripted');
  });

  it('builds the real Resend connector for deployed modes and demands the key', () => {
    // The test environment has no RESEND_API_KEY, so the deployed modes fail
    // loudly instead of silently trying to send with nothing.
    expect(() => createEmailConnector('development')).toThrow(/RESEND_API_KEY/);
    expect(() => createEmailConnector('production')).toThrow(EnvError);
  });
});
