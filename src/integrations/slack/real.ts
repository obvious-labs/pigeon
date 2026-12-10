/**
 * The real Slack connect plumbing (W-53): the connect flow hands the
 * pigeon-sev1138 Slack app the workspace's shared customer channels through
 * OAuth, and the connect domain stores the bot token from the exchange. The
 * mailbox adapter that reads and posts with that token arrives with its
 * connection package; until then the scripted double answers real modes
 * (decision 0008).
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

import { fetchWithDeadline } from '../deadline';
import { connectIncompleteWords } from '../../core/shared/error-words';
import type { SharedChannel } from './types';

/**
 * A refused OAuth state, carrying the stable, non-secret code the callback
 * redirects with (the GitHub flow's SignedStateError pattern): the sentence
 * is for the person, the code names the failing step in the callback URL.
 */
export class SlackStateError extends Error {
  constructor(
    message: string,
    readonly code: 'state_malformed' | 'state_forged' | 'state_expired',
  ) {
    super(message);
    this.name = 'SlackStateError';
  }
}

export interface SlackAppConfig {
  clientId: string;
  clientSecret: string;
}

const SLACK_API_BASE = 'https://slack.com/api';
const SLACK_TIMEOUT_MS = 10_000;

/**
 * Slack's requested scopes, in the authorize URL's order. The read scopes
 * are what let the connect flow map the workspace's channels (Sa6qoabJ):
 * conversations.list and conversations.info need channels:read (public)
 * and groups:read (private) on the bot token, and without the map intake
 * refuses every real message as unknown_channel. The Slack app config
 * must allow these scopes too — the reviewed copy lives in
 * scripts/slack-app-manifest.json (OD12-D1), and its drift test asserts
 * this list and the manifest never part ways.
 */
export const SLACK_SCOPES = [
  'channels:read',
  'channels:history',
  'groups:read',
  'users:read',
  'users:read.email',
  'chat:write',
];

/**
 * The install URL a Connect button sends the workspace admin to. `state`
 * carries the workspace id so the callback can attribute the grant;
 * `redirectUri` is this deployment's callback route.
 */
export function buildSlackInstallUrl(
  config: SlackAppConfig,
  options: {
    state: string;
    redirectUri: string;
  },
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    scope: SLACK_SCOPES.join(','),
    redirect_uri: options.redirectUri,
    state: options.state,
  });
  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

/**
 * One signed OAuth state: nonce, workspace, age. Mirrors the Gmail flow's
 * anti-forgery state (decision 0008): the HMAC stops a forged install link
 * from attaching an attacker's Slack grant to a victim's workspace, and the
 * age keeps a leaked link from connecting days later.
 */
export function buildSlackState(organizationId: string, secret: string, nonce?: string): string {
  const value = nonce ?? randomUUID();
  const issuedAt = Date.now().toString(36);
  const payload = `${value}.${organizationId}.${issuedAt}`;
  const signature = signPayload(payload, secret);
  return `${payload}.${signature}`;
}

export interface VerifiedSlackState {
  nonce: string;
  organizationId: string;
}

/**
 * Verifies signature and age (ten minutes). Throws with the reason instead of
 * returning null, so the callback can tell the user state expired versus was
 * rejected — the same contract as verifyGmailState.
 */
export function verifySlackState(
  state: string,
  secret: string,
  now = Date.now(),
): VerifiedSlackState {
  const parts = state.split('.');
  if (parts.length !== 4) {
    throw new SlackStateError('Malformed OAuth state.', 'state_malformed');
  }
  const [nonce, organizationId, issuedAt, signature] = parts;
  if (!nonce || !organizationId || !issuedAt || !signature) {
    throw new SlackStateError('Malformed OAuth state.', 'state_malformed');
  }
  const expected = signPayload(`${nonce}.${organizationId}.${issuedAt}`, secret);
  // timingSafeEqual demands equal buffer lengths; a tampered state usually
  // has a different length, and a different length is itself a mismatch.
  // Gate the safe compare on it so every forgery gets the same sentence.
  const presented = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (presented.length !== expectedBuffer.length || !timingSafeEqual(presented, expectedBuffer)) {
    throw new SlackStateError('OAuth state signature mismatch.', 'state_forged');
  }
  const ageMs = now - parseInt(issuedAt, 36);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 10 * 60 * 1000) {
    throw new SlackStateError('OAuth state expired; start the connection again.', 'state_expired');
  }
  return { nonce, organizationId };
}

function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

interface SlackOauthAccessResponse {
  ok: boolean;
  error?: string;
  access_token?: string;
  team?: { id?: string; name?: string };
}

/** The OAuth exchange for a code from the callback: one call, no SDK. */
export async function exchangeSlackCode(
  config: SlackAppConfig,
  options: { code: string; redirectUri: string; fetchImpl?: typeof fetch },
): Promise<
  { ok: true; botToken: string; teamId: string; teamName: string } | { ok: false; reason: string }
> {
  const params = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code: options.code,
    redirect_uri: options.redirectUri,
  });
  try {
    const response = await fetchWithDeadline(
      options.fetchImpl ?? fetch,
      `${SLACK_API_BASE}/oauth.v2.access?${params.toString()}`,
      { method: 'POST' },
      SLACK_TIMEOUT_MS,
      () => new Error('The Slack token exchange did not settle.'),
    );
    const data = (await response.json()) as SlackOauthAccessResponse;
    if (!data.ok || !data.access_token) {
      return {
        ok: false,
        reason: `Slack could not be connected: ${data.error ?? 'unknown error'}. Nothing was connected. Try again from its card.`,
      };
    }
    return {
      ok: true,
      botToken: data.access_token,
      teamId: data.team?.id ?? '',
      teamName: data.team?.name ?? '',
    };
  } catch {
    return { ok: false, reason: connectIncompleteWords('Slack') };
  }
}

interface SlackCursorResponse {
  ok: boolean;
  error?: string;
  channels?: {
    id?: string;
    name?: string;
    is_archived?: boolean;
    is_member?: boolean;
  }[];
  response_metadata?: { next_cursor?: string };
}

/**
 * The bot's shared channels (Sa6qoabJ): the connect flow calls this with
 * the freshly exchanged token so the channel-to-workspace map is true
 * from the first message, not only for channels a later join event
 * announces. Paginated; a channel is mapped only when the bot is a
 * member (it cannot read — nor receive events for — anything else) and
 * not archived. Slack's error code is returned verbatim so the connect
 * refusal can name the failing scope.
 */
export async function listSlackChannels(options: {
  botToken: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; channels: SharedChannel[] } | { ok: false; reason: string }> {
  const doFetch = options.fetchImpl ?? fetch;
  const channels: SharedChannel[] = [];
  let cursor: string | undefined;
  do {
    const params = new URLSearchParams({
      types: 'public_channel,private_channel',
      limit: '200',
    });
    if (cursor) params.set('cursor', cursor);
    let data: SlackCursorResponse;
    try {
      const response = await fetchWithDeadline(
        doFetch,
        `${SLACK_API_BASE}/conversations.list?${params.toString()}`,
        { headers: { authorization: `Bearer ${options.botToken}` } },
        SLACK_TIMEOUT_MS,
        () => new Error('The Slack channel list did not settle.'),
      );
      data = (await response.json()) as SlackCursorResponse;
    } catch {
      return { ok: false, reason: 'The Slack channel list did not settle.' };
    }
    if (!data.ok) return { ok: false, reason: data.error ?? 'unknown_error' };
    for (const channel of data.channels ?? []) {
      if (channel.id && channel.name && !channel.is_archived && channel.is_member) {
        channels.push({ channelId: channel.id, name: channel.name });
      }
    }
    cursor = data.response_metadata?.next_cursor || undefined;
  } while (cursor);
  return { ok: true, channels };
}

interface SlackChannelInfoResponse {
  ok: boolean;
  error?: string;
  channel?: { name?: string };
}

/**
 * The one channel's name, as a given bot token sees it (Sa6qoabJ): the
 * join handler probes each connected workspace's token with this — the
 * token whose conversations.info answers is the workspace the channel
 * belongs to. A refused lookup (channel_not_found for a token that
 * cannot see the channel) is the no-vote, not a failure.
 */
export async function getSlackChannelInfo(options: {
  botToken: string;
  channelId: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; name: string } | { ok: false; reason: string }> {
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const response = await fetchWithDeadline(
      doFetch,
      `${SLACK_API_BASE}/conversations.info?channel=${encodeURIComponent(options.channelId)}`,
      { headers: { authorization: `Bearer ${options.botToken}` } },
      SLACK_TIMEOUT_MS,
      () => new Error('The Slack channel lookup did not settle.'),
    );
    const data = (await response.json()) as SlackChannelInfoResponse;
    if (!data.ok || !data.channel?.name) {
      return { ok: false, reason: data.error ?? 'unknown_error' };
    }
    return { ok: true, name: data.channel.name };
  } catch {
    return { ok: false, reason: 'The Slack channel lookup did not settle.' };
  }
}
