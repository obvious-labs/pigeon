/**
 * Webhook and state signature plumbing, shared by every verifier: an HMAC
 * over a timestamped payload, compared in constant time. The per-provider
 * schemes (Slack's `v0` header, Standard Webhooks' svix headers, the signed
 * OAuth state) stay in their owners — this module holds only the shape they
 * share, so a scheme change cannot silently drop the timestamp window or
 * the timing-safe compare. Pure and unit-provable.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Constant-time equality. Unequal lengths refuse without comparing —
 * `timingSafeEqual` throws on them, and a length leak is itself a signal.
 */
export function safeEqual(a: string | Buffer, b: string | Buffer): boolean {
  const left = typeof a === 'string' ? Buffer.from(a, 'utf8') : a;
  const right = typeof b === 'string' ? Buffer.from(b, 'utf8') : b;
  return left.length === right.length && timingSafeEqual(left, right);
}

export interface TimestampedHmacOptions {
  /** The HMAC key, as the secret store holds it (raw or already decoded). */
  secret: string | Buffer;
  /** The canonical string the signature covers. */
  signedContent: string;
  /** The signature as the request carried it, scheme prefix already stripped. */
  providedSignature: string | undefined;
  /** How the provider encoded the digest. Default `hex`. */
  encoding?: 'hex' | 'base64';
  /** The epoch seconds the sender claimed. */
  timestamp: number;
  /** The replay window in seconds; a signature older — or further in the
   * future — than this is refused. */
  maxAgeSeconds: number;
  /** Epoch seconds now; tests inject. Defaults to the wall clock. */
  now?: number;
}

/**
 * HMAC-verify a timestamped signature in constant time: a present
 * signature, a timestamp inside the replay window, and a digest equal to
 * the recomputed one. Anything missing, stale, or forged is `false`, never
 * a throw — callers answer with 401, not a 500.
 */
export function verifyTimestampedHmac(options: TimestampedHmacOptions): boolean {
  const {
    secret,
    signedContent,
    providedSignature,
    encoding = 'hex',
    timestamp,
    maxAgeSeconds,
    now = Date.now() / 1000,
  } = options;
  if (providedSignature === undefined || providedSignature === '') {
    return false;
  }
  if (!Number.isFinite(timestamp)) {
    return false;
  }
  const age = Math.abs(now - timestamp);
  if (!Number.isFinite(age) || age > maxAgeSeconds) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(signedContent).digest(encoding);
  return safeEqual(Buffer.from(expected, encoding), Buffer.from(providedSignature, encoding));
}
