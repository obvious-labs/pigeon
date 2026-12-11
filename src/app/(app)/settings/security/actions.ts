'use server';

/**
 * The account-security server actions (issue #330): thin edges that resolve
 * the signed-in person from the session, call Better Auth's two-factor
 * endpoints or the account core, and return result objects the screen
 * draws. The disable action is deliberately a two-stroke: Better Auth's
 * passwordless disable endpoint accepts a request without a password, so
 * the action verifies possession of the current authenticator code first,
 * the re-auth the screen promises.
 */
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';

import { requireWorkspaceContext } from '@/auth/workspace';
import { postTwoFactorEndpoint } from '@/auth/two-factor-call';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { revokeMySession } from '@/core/account';
import { deleteAccount, DELETE_ACCOUNT_MISMATCH, soleOwnerRefusal } from '@/core/account/deletion';
import { recordTwoStepEvent } from '@/core/security/record';
import { getAuth } from '@/auth';
import QRCode from 'qrcode';

const CodeInput = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app');

const WRONG_CODE = 'That code did not match. Check your authenticator app and try again.';

export interface TotpEnrollment {
  /** The otpauth URI the authenticator app scans or accepts pasted. */
  totpUri: string;
  /** The same URI as a data-URL QR image, rendered in the dialog. */
  qrDataUrl: string;
  /** The recovery backup codes, shown once, at enrollment. */
  backupCodes: string[];
}

/**
 * The two-factor endpoints through the handler (the path the db tests
 * drive): the generated api methods for verify and disable take no
 * context argument, which would drop the cookies. The browser's own
 * headers carry the session; the helper builds the handler request's
 * headers itself, because a server action's content-type is not JSON and
 * the auth router refuses anything else (the F1 regression). An upstream
 * refusal is never silent: one log line with the stable event and the
 * upstream code, then the person-facing sentence.
 */
async function postToTwoFactor(
  path: string,
  body: unknown,
): Promise<{ ok: boolean; errorCode: string | null; data: unknown }> {
  const result = await postTwoFactorEndpoint(getAuth(), await headers(), path, body);
  if (!result.ok) {
    console.warn(`action refused: event=two_factor reason=${result.errorCode ?? 'unknown'}`);
  }
  return result;
}

function failOrWrongCode(
  response: {
    ok: boolean;
    errorCode: string | null;
  },
  fallback: string,
): ActionResult<null> | null {
  if (response.ok) return null;
  return actionFail(response.errorCode === 'INVALID_CODE' ? WRONG_CODE : fallback);
}

/**
 * Step one of turning two-step verification on (issue #330): Better Auth's
 * enable endpoint creates the encrypted secret and hands back the otpauth
 * URI and the backup codes. The factor is not armed yet, the confirming
 * code still has to match.
 */
export async function startTotpEnrollmentAction(): Promise<ActionResult<TotpEnrollment>> {
  let response: Awaited<ReturnType<typeof postToTwoFactor>>;
  try {
    response = await postToTwoFactor('/api/auth/two-factor/enable', { method: 'totp' });
  } catch {
    return actionFail('Pigeon could not start two-step verification. Try again.');
  }
  if (!response.ok) {
    return actionFail('Pigeon could not start two-step verification. Try again.');
  }
  const result = response.data as { totpURI?: string; backupCodes?: string[] } | null;
  if (!result?.totpURI || !result.backupCodes) {
    return actionFail('Pigeon could not start two-step verification. Try again.');
  }
  try {
    return actionOk({
      totpUri: result.totpURI,
      qrDataUrl: await QRCode.toDataURL(result.totpURI),
      backupCodes: result.backupCodes,
    });
  } catch {
    return actionFail('Pigeon could not start two-step verification. Try again.');
  }
}

/**
 * Step two (issue #330): the code from the authenticator app confirms the
 * enrollment. Better Auth's verify endpoint arms the factor on the first
 * valid code (twoFactorEnabled on the user, verified on the factor).
 */
export async function confirmTotpEnrollmentAction(input: {
  code: string;
}): Promise<ActionResult<null>> {
  const parsed = CodeInput.safeParse(input.code);
  if (!parsed.success) {
    return actionFail(parsed.error.issues[0]?.message ?? WRONG_CODE);
  }
  let response: Awaited<ReturnType<typeof postToTwoFactor>>;
  try {
    response = await postToTwoFactor('/api/auth/two-factor/verify-totp', {
      code: parsed.data,
    });
  } catch {
    return actionFail('Pigeon could not confirm two-step verification. Try again.');
  }
  const refused = failOrWrongCode(
    response,
    'Pigeon could not confirm two-step verification. Try again.',
  );
  if (refused) return refused;
  // The security log's two-step-on line (issue #331): written inline once
  // the factor is armed, on the workspace context the session resolves.
  const context = await requireWorkspaceContext();
  await recordTwoStepEvent(context.db, {
    organizationId: context.organizationId,
    userId: context.userId,
    on: true,
  });
  revalidatePath('/settings/security');
  return actionOk(null);
}

/**
 * Turning two-step verification off (issue #330) re-auths first: the same
 * verify endpoint refuses anything but the current code, and only a
 * verified code reaches the disable endpoint. A code from a stolen
 * browser tab alone cannot disarm the factor.
 */
export async function disableTotpAction(input: { code: string }): Promise<ActionResult<null>> {
  const parsed = CodeInput.safeParse(input.code);
  if (!parsed.success) {
    return actionFail(parsed.error.issues[0]?.message ?? WRONG_CODE);
  }
  let verified: Awaited<ReturnType<typeof postToTwoFactor>>;
  try {
    verified = await postToTwoFactor('/api/auth/two-factor/verify-totp', {
      code: parsed.data,
    });
  } catch {
    return actionFail('Pigeon could not confirm your code. Try again.');
  }
  const refused = failOrWrongCode(verified, 'Pigeon could not confirm your code. Try again.');
  if (refused) return refused;
  let disabled: Awaited<ReturnType<typeof postToTwoFactor>>;
  try {
    disabled = await postToTwoFactor('/api/auth/two-factor/disable', {});
  } catch {
    return actionFail('Pigeon could not turn off two-step verification. Try again.');
  }
  if (!disabled.ok) {
    return actionFail('Pigeon could not turn off two-step verification. Try again.');
  }
  // The security log's two-step-off line (issue #331): written inline once
  // the factor is disarmed, the same way the confirm action records.
  const context = await requireWorkspaceContext();
  await recordTwoStepEvent(context.db, {
    organizationId: context.organizationId,
    userId: context.userId,
    on: false,
  });
  revalidatePath('/settings/security');
  return actionOk(null);
}

/** The settings forms' value domains, parsed at the edge. */
const SessionIdInput = z.string().min(1).max(80);

/**
 * Ending one of the person's own sessions (issue #330): one scoped delete,
 * effective on the session's next request. Ending a row that already went
 * away is a quiet no-op, the outcome the person wanted holds either way.
 */
const TypedNameInput = z.string().min(1, 'Type the workspace name to confirm');

/**
 * Deleting the signed-in person's account (issue #332). The gate and the
 * typed confirmation live in the deletion core; the action only resolves
 * the session and translates the refusals into sentences. On success the
 * session row is gone; the client navigates home, where the signed-out
 * root redirects to sign-in.
 */
export async function deleteAccountAction(input: {
  typedName: string;
}): Promise<ActionResult<null>> {
  const parsed = TypedNameInput.safeParse(input.typedName);
  if (!parsed.success) {
    return actionFail(parsed.error.issues[0]?.message ?? DELETE_ACCOUNT_MISMATCH);
  }
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const result = await deleteAccount(db, {
    userId,
    organizationId,
    typedName: parsed.data,
  });
  if (!result.ok) {
    if (result.code === 'sole_owner') {
      return actionFail(soleOwnerRefusal(result.workspaceName));
    }
    return actionFail(DELETE_ACCOUNT_MISMATCH);
  }
  return actionOk(null);
}

/**
 * Ending one of the person's own sessions (issue #330): one scoped delete,
 * effective on the session's next request. Ending a row that already went
 * away is a quiet no-op, the outcome the person wanted holds either way.
 */
export async function revokeSessionAction(input: {
  sessionId: string;
}): Promise<ActionResult<null>> {
  const parsed = SessionIdInput.safeParse(input.sessionId);
  if (!parsed.success) {
    return actionFail('That session could not be read. Refresh the page and try again.');
  }
  const { db, userId } = await requireWorkspaceContext();
  await revokeMySession(db, { userId, sessionId: parsed.data });
  revalidatePath('/settings/security');
  return actionOk(null);
}
