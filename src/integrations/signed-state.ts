/**
 * Signed anti-forgery state for connect flows that hand the browser to a
 * provider and get it back (Gmail consent, GitHub App install). One scheme:
 * nonce.workspace.issuedAt[.claim].HMAC — the signature stops forged states,
 * the workspace binding stops a state minted in one workspace being spent in
 * another, and the age check stops a captured state living forever. A flow
 * that needs the state to carry one extra value (Gmail: the typed support
 * address) appends it as a base64url claim; the signature covers it.
 */
import { createHmac, randomUUID } from 'node:crypto';

import { safeEqual } from './signatures';

/** Why a state failed verification — the connect flows' reason codes. */
export type SignedStateErrorCode = 'state_malformed' | 'state_signature_mismatch' | 'state_expired';

/**
 * A state that failed verification. Typed (not just a sentence) so the
 * callback routes can log one stable reason code per failure path; the
 * message stays the user-facing sentence the flows already show.
 */
export class SignedStateError extends Error {
  readonly code: SignedStateErrorCode;

  constructor(code: SignedStateErrorCode, message: string) {
    super(message);
    this.name = 'SignedStateError';
    this.code = code;
  }
}

export function buildSignedState(
  organizationId: string,
  secret: string,
  nonce?: string,
  claim?: string,
): string {
  const value = nonce ?? randomUUID();
  const issuedAt = Date.now().toString(36);
  const payload = claim
    ? `${value}.${organizationId}.${issuedAt}.${claim}`
    : `${value}.${organizationId}.${issuedAt}`;
  const signature = signPayload(payload, secret);
  return `${payload}.${signature}`;
}

export interface VerifiedSignedState {
  nonce: string;
  organizationId: string;
  /** The optional extra signed value, as bound at build time (base64url). */
  claim?: string;
}

/**
 * Verifies signature and age (ten minutes). Throws with the reason instead of
 * returning null, so the callback can tell the user the state expired versus
 * was rejected.
 */
export function verifySignedState(
  state: string,
  secret: string,
  now = Date.now(),
): VerifiedSignedState {
  const parts = state.split('.');
  if (parts.length !== 4 && parts.length !== 5) {
    throw new SignedStateError('state_malformed', 'Malformed OAuth state.');
  }
  const [nonce, organizationId, issuedAt, claim, signature] =
    parts.length === 5 ? parts : [parts[0], parts[1], parts[2], undefined, parts[3]];
  if (!nonce || !organizationId || !issuedAt || !signature) {
    throw new SignedStateError('state_malformed', 'Malformed OAuth state.');
  }
  // A claim must be a single base64url segment: no dots (it would shift the
  // split) and no foreign characters a signer never emitted.
  if (claim !== undefined && !/^[A-Za-z0-9_-]+$/.test(claim)) {
    throw new SignedStateError('state_malformed', 'Malformed OAuth state.');
  }
  const expected = signPayload(
    claim
      ? `${nonce}.${organizationId}.${issuedAt}.${claim}`
      : `${nonce}.${organizationId}.${issuedAt}`,
    secret,
  );
  // A different length is itself a mismatch; safeEqual gates the safe
  // compare on it so every forgery gets the same sentence.
  if (!safeEqual(expected, signature)) {
    throw new SignedStateError('state_signature_mismatch', 'OAuth state signature mismatch.');
  }
  const ageMs = now - parseInt(issuedAt, 36);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 10 * 60 * 1000) {
    throw new SignedStateError('state_expired', 'OAuth state expired; start the connection again.');
  }
  return { nonce, organizationId, claim };
}

function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}
