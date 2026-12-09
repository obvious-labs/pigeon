/**
 * Slack request verification, in core because verification is a policy, not
 * an edge concern: which environments may take an unsigned event is a
 * security decision the route only reports. The route reads the body, calls
 * `verifySlackRequest`, and shapes the HTTP response; the scheme itself
 * (Slack's `v0` signature) rides the shared timestamped-HMAC helper in
 * `integrations/signatures`. Pure and unit-provable.
 */
import { verifyTimestampedHmac } from '@/integrations/signatures';

/** The app environments `src/env.ts` parses, restated so core never imports the env edge. */
export type SlackIntakeEnv = {
  appEnv: 'sandbox' | 'ci' | 'preview' | 'production';
  slackSigningSecret?: string;
};

/** Slack's replay window: a signature older than this is refused. */
const SIGNATURE_MAX_AGE_SECONDS = 5 * 60;

/**
 * The signature Slack sends as `v0=<hmac-sha256>` over
 * `v0:<timestamp>:<body>`, keyed with the app's signing secret. Slack names
 * the headers `X-Slack-Signature` and `X-Slack-Request-Timestamp` — the
 * timestamp must be read under that exact standard name, or real Slack
 * events fail verification while a synthetic probe passes (T15 finding).
 * Verified in constant time; anything missing or stale fails.
 */
export function verifySlackSignature(
  signingSecret: string,
  headers: Headers,
  body: string,
  now: Date = new Date(),
): boolean {
  const header = headers.get('x-slack-signature');
  const timestampHeader = headers.get('x-slack-request-timestamp');
  if (!header || !timestampHeader) {
    return false;
  }
  return verifyTimestampedHmac({
    secret: signingSecret,
    signedContent: `v0:${timestampHeader}:${body}`,
    providedSignature: header.replace(/^v0=/, ''),
    encoding: 'hex',
    timestamp: Number(timestampHeader),
    maxAgeSeconds: SIGNATURE_MAX_AGE_SECONDS,
    now: now.getTime() / 1000,
  });
}

export type SlackVerification = { ok: true } | { ok: false; status: 401 | 503; error: string };

/**
 * The route's whole verification posture, fail closed: a signed event is
 * verified; without a signing secret, every deployed environment (ci,
 * preview, production) refuses — an unauthenticated write into every
 * workspace is the alternative. Only the local sandbox keeps the unsigned
 * path, where the emulated intake runs without secrets.
 */
export function verifySlackRequest(
  env: SlackIntakeEnv,
  headers: Headers,
  body: string,
  now?: Date,
): SlackVerification {
  if (env.slackSigningSecret) {
    if (!verifySlackSignature(env.slackSigningSecret, headers, body, now)) {
      return { ok: false, status: 401, error: 'bad signature' };
    }
    return { ok: true };
  }
  if (env.appEnv !== 'sandbox') {
    return {
      ok: false,
      status: 503,
      error: 'Slack signing secret is not configured',
    };
  }
  return { ok: true };
}
