/**
 * The SMTP transport, against a mocked nodemailer: what goes in (from, to,
 * subject, html/text verbatim — the adapter never overrides the templates'
 * sender or subject), what comes out (the message id), the transport shape
 * (default host/port, STARTTLS required, 465 implicit TLS), and the refusal
 * paths — production-only credentials, and missing credentials in
 * production, both before any connection is attempted.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createTransport = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({
  // The adapter imports the default export; only createTransport is used.
  default: { createTransport },
}));

import { EnvError } from '@/env';

import { CredentialModeError } from '../errors';
import { createSmtpEmailConnector } from './smtp';
import type { SendEmailRequest } from './types';

const sendMail = vi.fn();

const request: SendEmailRequest = {
  from: 'Pigeon <hello@trypigeon.app>',
  to: 'wren@birdseed.example',
  subject: 'Your sign-in link for Pigeon',
  html: '<p>Press the button to sign in to Pigeon as wren@birdseed.example.</p>',
  text: 'Press the button to sign in to Pigeon as wren@birdseed.example.',
};

const productionCredentials = { user: 'pigeon@trypigeon.app', pass: 'app-password' };

describe('createSmtpEmailConnector', () => {
  beforeEach(() => {
    createTransport.mockReset();
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockReset();
  });

  it('demands the Workspace credentials in production', () => {
    expect(() => createSmtpEmailConnector({}, 'production')).toThrow(/SMTP_USER and SMTP_PASS/);
    expect(() => createSmtpEmailConnector({ user: 'pigeon@trypigeon.app' }, 'production')).toThrow(
      EnvError,
    );
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('refuses the production credentials outside production before any connection', () => {
    expect(() => createSmtpEmailConnector(productionCredentials, 'development')).toThrow(
      CredentialModeError,
    );
    expect(() => createSmtpEmailConnector(productionCredentials, 'emulated')).toThrow(
      /production credentials/,
    );
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('defaults to smtp.gmail.com on 587 with STARTTLS required', () => {
    createSmtpEmailConnector(productionCredentials, 'production');

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        requireTLS: true,
      }),
    );
  });

  it('honors the configured host and port, speaking TLS from the first byte on 465', () => {
    createSmtpEmailConnector(
      { ...productionCredentials, host: 'smtp.fastmail.com', port: 465 },
      'production',
    );

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.fastmail.com',
        port: 465,
        secure: true,
        requireTLS: false,
      }),
    );
  });

  it('sends the request fields verbatim and returns the message id', async () => {
    sendMail.mockResolvedValue({ messageId: '<smtp-1@trypigeon.app>' });
    const connector = createSmtpEmailConnector(productionCredentials, 'production');

    const result = await connector.send(request);

    expect(sendMail).toHaveBeenCalledWith({
      from: request.from,
      to: request.to,
      subject: request.subject,
      html: request.html,
      text: request.text,
    });
    expect(result).toMatchObject({ ok: true, id: '<smtp-1@trypigeon.app>' });
  });

  it('threads inReplyTo through the headers', async () => {
    sendMail.mockResolvedValue({ messageId: '<smtp-2@trypigeon.app>' });
    const connector = createSmtpEmailConnector(productionCredentials, 'production');

    await connector.send({ ...request, inReplyTo: '<original@birdseed.example>' });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { 'In-Reply-To': '<original@birdseed.example>' },
      }),
    );
  });

  it('surfaces a declined send instead of reporting success', async () => {
    sendMail.mockRejectedValue(new Error('550 5.7.1 relay access denied'));
    const connector = createSmtpEmailConnector(productionCredentials, 'production');

    await expect(connector.send(request)).rejects.toThrow(/550 5\.7\.1/);
  });
});
