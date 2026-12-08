/**
 * The Resend transport, against a mocked SDK: what goes in (from, to,
 * subject, html/text, In-Reply-To), what comes out (the send id), and the
 * two refusal paths — a declined send surfaces, credentials in the wrong
 * mode are refused before any request is made.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({
  // A regular function, not an arrow: the adapter constructs the client with
  // `new`, and only function mocks are constructable.
  Resend: vi.fn(function ResendMock() {
    return { emails: { send } };
  }),
}));

import { EnvError } from '@/env';
import { CredentialModeError } from '../errors';
import { createResendEmailConnector } from './resend';
import type { SendEmailRequest } from './types';

const request: SendEmailRequest = {
  from: 'Pigeon <hello@trypigeon.app>',
  to: 'wren@birdseed.example',
  subject: 'Your sign-in link for Pigeon',
  html: '<p>Press the button to sign in to Pigeon as wren@birdseed.example.</p>',
  text: 'Press the button to sign in to Pigeon as wren@birdseed.example.',
};

describe('createResendEmailConnector', () => {
  beforeEach(() => {
    send.mockReset();
  });

  it('demands an api key', () => {
    expect(() => createResendEmailConnector(undefined, 'development')).toThrow(/RESEND_API_KEY/);
    expect(() => createResendEmailConnector(undefined, 'development')).toThrow(EnvError);
  });

  it('refuses live credentials outside production before any request', () => {
    expect(() => createResendEmailConnector('re_live_abc', 'development')).toThrow(
      CredentialModeError,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses test credentials in production before any request', () => {
    expect(() => createResendEmailConnector('re_test_abc', 'production')).toThrow(
      CredentialModeError,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the request fields and returns the send id', async () => {
    send.mockResolvedValue({ data: { id: 'send-1' }, error: null });
    const connector = createResendEmailConnector('re_abc123', 'production');

    const result = await connector.send(request);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: request.from,
        to: request.to,
        subject: request.subject,
        html: request.html,
        text: request.text,
      }),
    );
    expect(result).toMatchObject({ ok: true, id: 'send-1' });
  });

  it('threads inReplyTo through the headers', async () => {
    send.mockResolvedValue({ data: { id: 'send-2' }, error: null });
    const connector = createResendEmailConnector('re_abc123', 'development');

    await connector.send({ ...request, inReplyTo: '<original@birdseed.example>' });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { 'In-Reply-To': '<original@birdseed.example>' },
      }),
    );
  });

  it('surfaces a declined send instead of reporting success', async () => {
    send.mockResolvedValue({
      data: null,
      error: { name: 'restricted_api_key', message: 'This key cannot send emails.' },
    });
    const connector = createResendEmailConnector('re_abc123', 'development');

    await expect(connector.send(request)).rejects.toThrow(/restricted_api_key/);
  });
});
