/**
 * The intake webhook route against the emulated adapter: signature
 * refusal, the unset-secret refusal, payload rejection, and the received
 * outcome — with the core webhook flow mocked, because the route's own
 * job is the HTTP mapping (each outcome kind to its status), and the
 * seam itself has its own unit suite plus a PGlite persistence suite
 * (email-intake.db.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from './route';
import { getEnv } from '@/env';
import { intakeEmailWebhook, type EmailWebhookOutcome } from '@/core/conversations/email-intake';

vi.mock('@/db', () => ({ getDb: vi.fn(() => 'db-handle') }));
vi.mock('@/env', () => ({ getEnv: vi.fn() }));
vi.mock('@/core/conversations/email-intake', () => ({ intakeEmailWebhook: vi.fn() }));

beforeEach(() => {
  vi.mocked(getEnv).mockReturnValue({
    appEnv: 'sandbox',
    emailIntakeWebhookSecret: 'test-intake-secret',
  } as ReturnType<typeof getEnv>);
});

afterEach(() => {
  vi.mocked(getEnv).mockReset();
  vi.mocked(intakeEmailWebhook).mockReset();
});

function requestFor(): Request {
  return new Request('http://x/api/integrations/email/events', { method: 'POST', body: 'x' });
}

describe('POST /api/integrations/email/events', () => {
  it.each([
    ['secret_unconfigured', { kind: 'secret_unconfigured' } as const, 503],
    ['unauthorized', { kind: 'unauthorized' } as const, 401],
    ['unrecognized', { kind: 'unrecognized' } as const, 200],
    ['ignored: unknown recipient', { kind: 'ignored', reason: 'unknown_recipient' } as const, 200],
    [
      'ignored: connector off',
      { kind: 'ignored', reason: 'connector_not_connected' } as const,
      200,
    ],
  ])('maps %s to %i', async (_name, outcome, expectedStatus) => {
    vi.mocked(intakeEmailWebhook).mockResolvedValue(outcome as EmailWebhookOutcome);
    const response = await POST(requestFor());
    expect(response.status).toBe(expectedStatus);
  });

  it('maps a received outcome to the conversation report', async () => {
    vi.mocked(intakeEmailWebhook).mockResolvedValue({
      kind: 'received',
      organizationId: 'org_1',
      conversationId: 'conv_1',
      created: true,
    });
    const response = await POST(requestFor());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      action: 'received',
      organizationId: 'org_1',
      conversationId: 'conv_1',
      created: true,
    });
    expect(vi.mocked(intakeEmailWebhook)).toHaveBeenCalledWith(
      'db-handle',
      expect.objectContaining({ emailIntakeWebhookSecret: 'test-intake-secret' }),
      expect.any(Headers),
      'x',
    );
  });
});
