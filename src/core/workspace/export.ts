/**
 * The workspace export's core (issue #332): the owner asks for the
 * workspace's data as JSON. A small export hands the file back inline for
 * the browser to download; a large one emails the owner a signed link to
 * `/api/export/<token>`, which regenerates the file from the rows at fetch
 * time — no file is stored anywhere, so the link goes stale when the token
 * expires and there is no copy to leak. The link's token is HMAC-signed
 * with the app's own auth secret and expires in a day.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { getEnv, DEV_ONLY_AUTH_SECRET } from '@/env';
import { createEmailConnector } from '@/integrations/email';
import { resolveAdapterMode } from '@/integrations/modes';
import type { EmailConnector } from '@/integrations/email/types';
import { renderEmail } from '@/emails/render';
import { ExportEmail, pigeonSender } from '@/emails/pigeon';
import { recordSecurityEvent } from '@/data-access/security-events';
import { buildWorkspaceExport, type WorkspaceExport } from '@/data-access/export';
import type { AnyDb } from '@/data-access/types';

/** The export reader, re-exported for the edges. */
export {
  buildWorkspaceExport,
  getExportRequester,
  type WorkspaceExport,
} from '@/data-access/export';

/** An export at or under this size downloads inline; above it, email wins. */
export const EXPORT_INLINE_LIMIT_BYTES = 1_048_576; // 1 MiB

/** The emailed link stays valid for a day; then the token refuses. */
export const EXPORT_LINK_TTL_HOURS = 24;

/** Pure: the delivery a serialized export of this byte size takes. */
export function decideExportDelivery(bytes: number): 'inline' | 'email' {
  return bytes <= EXPORT_INLINE_LIMIT_BYTES ? 'inline' : 'email';
}

/** The export as the file carries it: one JSON document. */
export function serializeExport(data: WorkspaceExport): string {
  return JSON.stringify(data);
}

/**
 * The dev fallback matches the auth module's own (DEV_ONLY_AUTH_SECRET):
 * sandbox and CI only; preview and production set BETTER_AUTH_SECRET.
 */
function exportSigningKey(): string {
  return getEnv().betterAuthSecret ?? DEV_ONLY_AUTH_SECRET;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

/**
 * The link token: base64url(payload).base64url(hmac). The payload names the
 * workspace and the requester and carries its own expiry; the signature is
 * the auth secret's HMAC-SHA256 over the payload, so a forged or expired
 * token is refused without any server-side state.
 */
export function signExportToken(input: {
  organizationId: string;
  userId: string;
  expiresAt: Date;
}): string {
  const payload = base64url(
    JSON.stringify({
      organizationId: input.organizationId,
      userId: input.userId,
      expiresAt: input.expiresAt.toISOString(),
    }),
  );
  const signature = createHmac('sha256', exportSigningKey()).update(payload).digest();
  return `${payload}.${base64url(signature)}`;
}

export type ExportTokenVerdict =
  | { ok: true; organizationId: string; userId: string }
  | { ok: false; code: 'malformed' | 'expired' };

/** Verify a token: signature first, then expiry. Refusals say which. */
export function verifyExportToken(token: string, now: Date): ExportTokenVerdict {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) {
    return { ok: false, code: 'malformed' };
  }
  const expected = createHmac('sha256', exportSigningKey()).update(payload).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, 'base64url');
  } catch {
    return { ok: false, code: 'malformed' };
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, code: 'malformed' };
  }
  let decoded: { organizationId?: unknown; userId?: unknown; expiresAt?: unknown };
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, code: 'malformed' };
  }
  const { organizationId, userId, expiresAt } = decoded;
  if (
    typeof organizationId !== 'string' ||
    typeof userId !== 'string' ||
    typeof expiresAt !== 'string'
  ) {
    return { ok: false, code: 'malformed' };
  }
  if (new Date(expiresAt).getTime() <= now.getTime()) {
    return { ok: false, code: 'expired' };
  }
  return { ok: true, organizationId, userId };
}

/** The email connector an export send uses when no test supplies one. */
function defaultExportEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/**
 * Build the export and deliver it: inline below the size limit, otherwise
 * by an emailed link. The security event rides delivery, not the ask:
 * an export that never left the workspace is not an export.
 */
export async function deliverWorkspaceExport(
  db: AnyDb,
  input: {
    organizationId: string;
    userId: string;
    /** The requesting owner's address; the email path sends the link here. */
    ownerEmail: string;
    ownerName: string;
    now: Date;
    email?: EmailConnector;
  },
): Promise<
  | { ok: true; delivery: 'inline'; json: string; filename: string }
  | { ok: true; delivery: 'email'; filename: string }
  | { ok: false; code: 'email_failed' }
> {
  const data = await buildWorkspaceExport(db, input.organizationId);
  const json = serializeExport(data);
  const filename = `pigeon-${data.workspace.slug}-export.json`;

  if (decideExportDelivery(Buffer.byteLength(json, 'utf8')) === 'inline') {
    await recordSecurityEvent(db, {
      organizationId: input.organizationId,
      action: 'workspace_exported',
      detail: 'Workspace data was exported as a JSON file.',
      actorUserId: input.userId,
    });
    return { ok: true, delivery: 'inline', json, filename };
  }

  const expiresAt = new Date(input.now);
  expiresAt.setHours(expiresAt.getHours() + EXPORT_LINK_TTL_HOURS);
  const token = signExportToken({
    organizationId: input.organizationId,
    userId: input.userId,
    expiresAt,
  });
  const exportUrl = `${getEnv().appUrl}/api/export/${token}`;
  const email = input.email ?? defaultExportEmailConnector();
  const rendered = await renderEmail(
    ExportEmail({
      ownerName: input.ownerName,
      workspaceName: data.workspace.name,
      exportUrl,
      expiresInWords: `${EXPORT_LINK_TTL_HOURS} hours`,
    }),
  );
  try {
    await email.send({
      from: pigeonSender(),
      to: input.ownerEmail,
      subject: `Your ${data.workspace.name} export is ready`,
      html: rendered.html,
      text: rendered.text,
    });
  } catch (error) {
    console.error('[export] The export email was refused by the transport.', error);
    return { ok: false, code: 'email_failed' };
  }
  await recordSecurityEvent(db, {
    organizationId: input.organizationId,
    action: 'workspace_exported',
    detail: 'Workspace data was exported; the download link was emailed to the owner.',
    actorUserId: input.userId,
  });
  return { ok: true, delivery: 'email', filename };
}
