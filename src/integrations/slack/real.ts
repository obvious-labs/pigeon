/**
 * The real Slack adapter (W-53): the connect flow hands a workspace's shared
 * customer channels to the pigeon-sev1138 Slack app through OAuth, and the
 * adapter reads and posts with the bot token it stores. The ask is only what
 * the manage dialog says: read invited channels, read names and emails,
 * post replies and one-liners. fetch is injected so tests run offline.
 */
import { fetchWithDeadline } from '../deadline';
import type { ChannelMessage, SlackConnectResult, SlackConnector } from './types';

export interface SlackAppConfig {
  clientId: string;
  clientSecret: string;
}

export interface SlackRealOptions {
  /** The bot token from the OAuth exchange (xoxb-...). */
  botToken: string;
  fetchImpl?: typeof fetch;
}

const SLACK_API_BASE = 'https://slack.com/api';
const SLACK_TIMEOUT_MS = 10_000;

/** Slack's requested scopes, in the authorize URL's order. */
export const SLACK_SCOPES = ['channels:history', 'users:read', 'users:read.email', 'chat:write'];

/**
 * The install URL a Connect button sends the workspace admin to. `state`
 * carries the workspace id so the callback can attribute the grant;
 * `redirectUri` is this deployment's callback route.
 */
export function buildSlackInstallUrl(config: SlackAppConfig, options: {
  state: string;
  redirectUri: string;
}): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    scope: SLACK_SCOPES.join(','),
    redirect_uri: options.redirectUri,
    state: options.state,
  });
  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

interface SlackOauthAccessResponse {
  ok: boolean;
  error?: string;
  access_token?: string;
  team?: { id?: string; name?: string };
}

interface SlackConversation {
  id?: string;
  name?: string;
  is_channel?: boolean;
}

interface SlackConversationListResponse {
  ok: boolean;
  error?: string;
  channels?: SlackConversation[];
}

interface SlackHistoryResponse {
  ok: boolean;
  error?: string;
  messages?: { text?: string; user?: string; ts?: string }[];
}

interface SlackUsersInfoResponse {
  ok: boolean;
  error?: string;
  user?: { name?: string; profile?: { email?: string; display_name?: string } };
}

interface SlackPostResponse {
  ok: boolean;
  error?: string;
  ts?: string;
}

export function createSlackRealConnector(options: SlackRealOptions): SlackConnector {
  const doFetch = options.fetchImpl ?? fetch;

  async function slackFetch<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetchWithDeadline(
      doFetch,
      `${SLACK_API_BASE}${path}`,
      init ?? {},
      SLACK_TIMEOUT_MS,
      () => new Error('The Slack request did not settle.'),
    );
    return (await response.json()) as T;
  }

  function authedInit(init?: RequestInit): RequestInit {
    return {
      ...init,
      headers: {
        Authorization: `Bearer ${options.botToken}`,
        'Content-Type': 'application/json; charset=utf-8',
        ...init?.headers,
      },
    };
  }

  async function userName(userId: string): Promise<string> {
    const data = await slackFetch<SlackUsersInfoResponse>(
      `/users.info?user=${encodeURIComponent(userId)}`,
      authedInit(),
    );
    return data.user?.profile?.email ?? data.user?.name ?? data.user?.profile?.display_name ?? userId;
  }

  return {
    async connect(): Promise<SlackConnectResult> {
      const data = await slackFetch<SlackConversationListResponse>(
        '/conversations.list?limit=200&types=public_channel,private_channel',
        authedInit(),
      );
      if (!data.ok) return { ok: false, reason: `Slack could not list channels: ${data.error ?? 'unknown error'}` };
      const shared = (data.channels ?? []).filter((channel) => channel.is_channel);
      return { ok: true, sharedChannels: shared.length };
    },

    async fetchSharedChannelMessages(channelId): Promise<ChannelMessage[]> {
      const data = await slackFetch<SlackHistoryResponse>(
        `/conversations.history?channel=${encodeURIComponent(channelId)}&limit=50`,
        authedInit(),
      );
      if (!data.ok) return [];
      const messages: ChannelMessage[] = [];
      for (const message of data.messages ?? []) {
        if (!message.user || !message.text || !message.ts) continue;
        messages.push({
          channelId,
          threadId: message.ts,
          author: await userName(message.user),
          text: message.text,
          sentAt: message.ts,
        });
      }
      return messages;
    },

    async postReply(threadId, text): Promise<{ ok: true; postedAt: string } | { ok: false; reason: string }> {
      // Slack's chat.postMessage replies in-thread when thread_ts is set;
      // the channel is carried by the thread id's prefix before the dot.
      const data = await slackFetch<SlackPostResponse>(
        '/chat.postMessage',
        authedInit({
          method: 'POST',
          body: JSON.stringify({ channel: threadId.split('.')[0], thread_ts: threadId, text }),
        }),
      );
      if (!data.ok || !data.ts) {
        return { ok: false, reason: `Slack could not post the reply: ${data.error ?? 'unknown error'}` };
      }
      return { ok: true, postedAt: data.ts };
    },
  };
}

/** The OAuth exchange for a code from the callback: one call, no SDK. */
export async function exchangeSlackCode(
  config: SlackAppConfig,
  options: { code: string; redirectUri: string; fetchImpl?: typeof fetch },
): Promise<
  | { ok: true; botToken: string; teamId: string; teamName: string }
  | { ok: false; reason: string }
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
      return { ok: false, reason: `Slack could not complete the connection: ${data.error ?? 'unknown error'}` };
    }
    return {
      ok: true,
      botToken: data.access_token,
      teamId: data.team?.id ?? '',
      teamName: data.team?.name ?? '',
    };
  } catch {
    return { ok: false, reason: 'Slack could not complete the connection. Try again.' };
  }
}
