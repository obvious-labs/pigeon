/**
 * The one action runner's pins (woc_er5): an unexpected throw from a
 * server action becomes the one beside-the-control sentence — never raw
 * error text, never the page boundary — while the server's own
 * ActionResult envelope passes through untouched and a framework
 * redirect still throws for the router.
 */
import { describe, expect, it, vi } from 'vitest';

import { actionFail, actionOk, type ActionResult } from './action-result';
import { ACTION_FAILED } from './error-words';
import { runAction, runActionValue } from './run-action';

describe('runAction (woc_er5)', () => {
  it('passes a successful envelope through untouched', async () => {
    const result = await runAction(async () => actionOk('ok' as const));
    expect(result).toEqual({ ok: true, data: 'ok' });
  });

  it('passes the server refusal words through untouched', async () => {
    const result = await runAction(async () => actionFail('Refresh to see where this stands.'));
    expect(result).toEqual({ ok: false, error: 'Refresh to see where this stands.' });
  });

  it('turns an unexpected throw into the beside-the-control words', async () => {
    const result = await runAction<ActionResult<'ok'>>(async () => {
      throw new Error('connect ECONNREFUSED 10.0.0.1:443');
    });
    expect(result).toEqual({ ok: false, error: ACTION_FAILED.words });
    expect(result.ok).toBe(false);
  });

  it('never leaks the raw error message into the words', async () => {
    const result = await runAction(async () => {
      throw new Error('secret-internal-table "user_0xdeadbeef" not found');
    });
    expect((result as { error: string }).error).not.toContain('secret-internal-table');
    expect((result as { error: string }).error).not.toContain('user_0xdeadbeef');
  });

  it('logs the raw error for the console, not the screen', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await runAction(async () => {
        throw new Error('the raw bug');
      });
      expect(errorLog).toHaveBeenCalledWith('The action did not go through.', expect.any(Error));
    } finally {
      errorLog.mockRestore();
    }
  });

  it('rethrows a framework redirect so the router still navigates', async () => {
    const redirect = { digest: 'NEXT_REDIRECT;replace;/inbox/all;307;' };
    await expect(
      runAction(async () => {
        throw redirect;
      }),
    ).rejects.toBe(redirect);
  });
});

describe('runActionValue (woc_er5)', () => {
  it('wraps a plain success value as the envelope data', async () => {
    const result = await runActionValue(async () => ({ holeName: 'Bug', why: 'w', next: 'n' }));
    expect(result).toEqual({ ok: true, data: { holeName: 'Bug', why: 'w', next: 'n' } });
  });

  it('turns an unexpected throw into the beside-the-control words', async () => {
    const result = await runActionValue(async () => {
      throw new Error('model socket hang up');
    });
    expect(result).toEqual({ ok: false, error: ACTION_FAILED.words });
  });
});
