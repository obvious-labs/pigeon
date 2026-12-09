/**
 * The real Slack adapter (C-11, W-53): posts replies into a shared
 * customer channel's thread through Slack's chat.postMessage with the bot
 * token the connect flow stored (decision 0008's connector seam — no SDK,
 * one fetch per call, injected so tests run offline).
 */
import type { SlackConnector, SlackPostReplyResult, SlackReplyRequest } from './types';
import { fetchWithDeadline } from '../deadline';

export interface SlackApiOptions {
  botToken: string;
  fetchImpl?: typeof fetch;
}

const SLACK_API_BASE = 'https://slack.com/api';

/** The Slack request deadline (the /onboarding 504 lesson, T7): every call races it. */
const SLACK_TIMEOUT_MS = 10_000;

interface SlackPostMessageResponse {
  ok: boolean;
  error?: string;
  ts?: string;
}

/** Posts the reply into the thread, as the W-53 scopes allow. */
async function postSlackThreadReply(
  options: SlackApiOptions,
  request: SlackReplyRequest,
): Promise<SlackPostReplyResult> {
  if (!request.channelId) {
    // Slack's chat.postMessage takes the channel id and the parent
    // message's ts together; a ts alone cannot be resolved back to a
    // channel. A thread stored before the channel id was persisted cannot
    // be routed — the send fails honestly instead of guessing.
    return { ok: false, reason: 'The Slack channel this thread lives in was not stored.' };
  }
  const doFetch = options.fetchImpl ?? fetch;
  const response = await fetchWithDeadline(
    doFetch,
    `${SLACK_API_BASE}/chat.postMessage`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${options.botToken}`,
        'content-type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify({
        channel: request.channelId,
        thread_ts: request.threadId,
        text: request.text,
      }),
    },
    SLACK_TIMEOUT_MS,
    () => new Error(`Slack send did not answer within ${SLACK_TIMEOUT_MS / 1000}s.`),
  );
  const data = (await response.json()) as SlackPostMessageResponse;
  if (!response.ok || !data.ok) {
    return { ok: false, reason: `Slack send failed (${data.error ?? response.status}).` };
  }
  return { ok: true, postedAt: new Date().toISOString() };
}

/** The SlackConnector a real bot token produces. */
export function createSlackApiConnector(options: SlackApiOptions): SlackConnector {
  return {
    async connect() {
      // The connect flow owns the OAuth exchange (completeSlackConnect);
      // a built-from-token adapter is already connected.
      return { ok: true, sharedChannels: 0 };
    },
    async fetchSharedChannelMessages() {
      // The mailbox read is the connect package's job (W-53); the reply
      // path never needs it.
      throw new Error('The Slack mailbox read is not part of the reply connector.');
    },
    async postReply(request) {
      return postSlackThreadReply(options, request);
    },
  };
}
