import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/env', () => ({
  getEnv: () => ({ appEnv: 'sandbox', allowFaultSwitches: true, allowPreviewFaultSwitches: false }),
}));

import { POST } from './route';
import { billingDeclineArmedState, resetBillingDecline } from '@/emulated/shared-faults';

/**
 * The billing fault's kind spelling (W-74): the checker recipes and the
 * work order write `decline`, the shared FaultKind union spells it
 * `declined` — before the alias, one of the two was always a 400, and a
 * checker following the docs could not arm the switch at all. Both
 * spellings must arm the same one-shot switch.
 */

function post(body: unknown): Promise<Response> {
  return POST(
    new Request('http://localhost/api/dev/fault', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('the fault route billing target', () => {
  beforeEach(() => {
    resetBillingDecline();
  });

  it('arms on the documented "decline" spelling', async () => {
    const response = await post({ target: 'billing', kind: 'decline' });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      armed: true,
      fault: { kind: 'declined', target: 'billing' },
    });
    expect(billingDeclineArmedState()).toBe(true);
  });

  it('arms on the union\'s "declined" spelling — the same switch', async () => {
    const response = await post({ target: 'billing', kind: 'declined' });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      armed: true,
      fault: { kind: 'declined', target: 'billing' },
    });
    expect(billingDeclineArmedState()).toBe(true);
  });

  it('refuses a billing fault with a non-decline kind', async () => {
    const response = await post({ target: 'billing', kind: 'down' });
    expect(response.status).toBe(400);
    expect(billingDeclineArmedState()).toBe(false);
  });

  it('reset clears the armed decline', async () => {
    await post({ target: 'billing', kind: 'decline' });
    const response = await post({ reset: true });
    expect(response.status).toBe(200);
    expect(billingDeclineArmedState()).toBe(false);
  });
});
