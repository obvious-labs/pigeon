/**
 * The signed Slack challenge probe (criterion OD12-3): a checker runs this
 * against a deployment's events route to verify Slack's url_verification
 * contract end to end. It computes Slack's own signing scheme —
 * `v0=<hmac-sha256>` over `v0:<timestamp>:<raw body>`, keyed with the app's
 * signing secret — sends the url_verification body, and asserts the response
 * is exactly the challenge string with content-type text/plain (not a JSON
 * wrapper). It then signs a second probe with a wrong secret and asserts the
 * route refuses it: a route that echoes the challenge to a bad signature
 * fails this probe loudly. Any failure exits nonzero with one structured
 * line naming what was wrong.
 *
 * Usage:
 *   pnpm slack:probe https://trypigeon.app
 *
 * The signing secret comes from SLACK_SIGNING_SECRET in the environment
 * (the same var the events route reads); the challenge text and base URL
 * can be overridden with --challenge=... and a positional base URL.
 */
import { createHmac, randomBytes } from 'node:crypto';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined =>
  args
    .find((arg) => arg.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
const positional = args.find((arg) => !arg.startsWith('--'));

const baseUrl = (positional ?? process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const challenge = flag('challenge') ?? `pigeon-probe-${randomBytes(8).toString('hex')}`;
const signingSecret = process.env.SLACK_SIGNING_SECRET;

if (!signingSecret) {
  console.error(
    JSON.stringify({
      event: 'slack_challenge_probe_failed',
      reason:
        'SLACK_SIGNING_SECRET is not set; the probe refuses to send an unsigned request (deployed routes refuse those too).',
    }),
  );
  process.exit(1);
}

const body = JSON.stringify({ type: 'url_verification', challenge });
const timestampSeconds = Math.floor(Date.now() / 1000).toString();

function signedHeaders(secret: string): Record<string, string> {
  const signature = createHmac('sha256', secret)
    .update(`v0:${timestampSeconds}:${body}`)
    .digest('hex');
  return {
    'content-type': 'application/json',
    'x-slack-signature': `v0=${signature}`,
    'x-slack-request-timestamp': timestampSeconds,
  };
}

function fail(reason: string, detail: unknown): never {
  console.error(JSON.stringify({ event: 'slack_challenge_probe_failed', reason, detail }));
  process.exit(1);
}

async function probe(secret: string): Promise<Response> {
  const response = await fetch(`${baseUrl}/api/integrations/slack/events`, {
    method: 'POST',
    headers: signedHeaders(secret),
    body,
    signal: AbortSignal.timeout(10_000),
  }).catch((error: unknown) => {
    fail('request_failed', error instanceof Error ? error.message : error);
  });
  return response;
}

// Phase 1: a correctly signed url_verification must come back as the raw
// challenge, plain text — Slack's documented contract.
const good = await probe(signingSecret);
const goodBody = await good.text();
if (good.status !== 200) fail('unexpected_status', { status: good.status, body: goodBody });
if (!good.headers.get('content-type')?.startsWith('text/plain')) {
  fail('wrapper_or_wrong_content_type', {
    contentType: good.headers.get('content-type'),
    body: goodBody,
  });
}
if (goodBody !== challenge) {
  // The historical bug: a {"action":"challenge"} JSON wrapper where Slack
  // requires the bare string.
  fail('challenge_not_echoed_raw', { expected: challenge, received: goodBody });
}

// Phase 2: a bad signature must be refused, never answered with the
// challenge — the challenge response is the route's one trust signal.
const bad = await probe(`${signingSecret}x`);
const badBody = await bad.text();
if (bad.status === 200 && badBody === challenge) {
  fail('bad_signature_accepted', { status: bad.status, body: badBody });
}
if (bad.status < 400) {
  fail('bad_signature_not_refused', { status: bad.status, body: badBody });
}

process.stdout.write(
  JSON.stringify({
    event: 'slack_challenge_probe_ok',
    baseUrl,
    challengeEchoed: true,
    badSignatureRefusedWith: bad.status,
  }) + '\n',
);
