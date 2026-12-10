import type { ConnectorKind } from '@/core/shared/enums';
import {
  getConnectorCredentials,
  overwriteConnectorAccessToken,
} from '@/data-access/connector-credentials';
import type { AnyDb } from '@/data-access/types';

import { readConnectorCredentials } from './credentials';

/**
 * The checker-facing credential fault (the preview-only revoke switch,
 * deciding to break the stored credential rather than write a synthetic
 * state): corrupts one workspace's stored connector credential ciphertext
 * so the real decryption-failure path — readConnectorCredentials →
 * handleDecryptionFailure → markConnectorNeedsAttention — marks the
 * connector `needs_attention`, exactly what a genuinely revoked key
 * trips. The card's W-59 words, the count and the sidebar all read that
 * state through honestConnectorState; no status is written here.
 *
 * Unlike the process-wide connect-flow fault (connector-faults.ts),
 * arming performs the corruption and one real read immediately — there is
 * no armed flag for a later flow to consult — and the corrupted row
 * persists until a reconnect, which is the recovery. Only the row the
 * request names (one organization × kind) is touched; a preview shares
 * the production database, so the boundary matters.
 *
 * Preview-only: the route's `sharedFaultDecision` gate arms this switch
 * in the sandbox (ALLOW_FAULT_SWITCHES) and on preview deployments only
 * with ALLOW_PREVIEW_FAULT_SWITCHES; on production the route is a literal
 * 404. The recipe lives in docs/getting-started.md ("Useful extras").
 */

/** The last armed revoke, for the fault route's GET, or undefined. */
interface RevokeRecord {
  kind: ConnectorKind;
  organizationId: string;
  markedAt: string;
}

/** Where the last-arm record lives, shared by every bundle copy. */
const STORE_KEY = '__pigeon_connectorCredentialRevoke';

function globalStore(): { record?: RevokeRecord } {
  const host = globalThis as typeof globalThis & { [STORE_KEY]?: { record?: RevokeRecord } };
  host[STORE_KEY] ??= {};
  return host[STORE_KEY];
}

/** Why an arm did not take: the row is missing, or not in `connected`. */
export type ConnectorCredentialRevokeRefusal = 'missing_row' | 'not_connected';

export type ConnectorCredentialRevokeOutcome =
  | { armed: true; record: RevokeRecord }
  | { armed: false; reason: ConnectorCredentialRevokeRefusal | 'not_marked' };

/**
 * The corruption value: deliberately not `pgn1.` ciphertext, so
 * decryptCredential fails closed with a format error — the same failure
 * class a damaged or re-keyed ciphertext produces in production.
 */
function corruptCiphertext(): string {
  return `revoked-by-fault-switch.${new Date().toISOString()}`;
}

/**
 * Arm the revoke on one workspace row: corrupt its stored access-token
 * ciphertext, then read the credential through the real path so the
 * decryption failure marks the connector `needs_attention`.
 */
export async function armConnectorCredentialRevoke(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<ConnectorCredentialRevokeOutcome> {
  const row = await getConnectorCredentials(db, input);
  if (!row) return { armed: false, reason: 'missing_row' };
  if (row.state !== 'connected') return { armed: false, reason: 'not_connected' };

  await overwriteConnectorAccessToken(db, {
    organizationId: input.organizationId,
    kind: input.kind,
    accessToken: corruptCiphertext(),
  });

  // The real machinery: this read fails decryption and marks the row
  // needs_attention (the graceful default — the error is not rethrown).
  await readConnectorCredentials(db, input);

  const after = await getConnectorCredentials(db, input);
  if (after?.state !== 'needs_attention') {
    return { armed: false, reason: 'not_marked' };
  }

  const record: RevokeRecord = {
    kind: input.kind,
    organizationId: input.organizationId,
    markedAt: new Date().toISOString(),
  };
  globalStore().record = record;
  return { armed: true, record };
}

/** Forget the last-arm record. The corrupted row itself is not restored — reconnect is the recovery. */
export function resetConnectorCredentialRevoke(): void {
  globalStore().record = undefined;
}

/** The last armed revoke as a plain record for the route's response, or undefined. */
export function connectorCredentialRevokeState(): RevokeRecord | undefined {
  return globalStore().record;
}
