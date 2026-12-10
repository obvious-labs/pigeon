import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createSlackDouble } from '@/emulated/slack-double';
import { createSlackApiConnector } from './api';
import { exchangeSlackCode, listSlackChannels } from './real';
import type { Env } from '@/env';
import type { SharedChannel, SlackConnector } from './types';

/** The stored token in emulated mode: a marker, never a credential. */
const EMULATED_BOT_TOKEN = 'xoxb-emulated';

/** What the connect flow's exchange step returns, real or emulated. */
export type SlackConnectExchange =
  | {
      ok: true;
      botToken: string;
      teamName: string | null;
      sharedChannelCount: number | null;
      /** The bot's channels: the connect flow maps these. */
      channels: SharedChannel[];
    }
  | { ok: false; reason: string };

/**
 * The connect flow's exchange step, dispatched per mode (decision 0008):
 * the real adapter swaps the OAuth code for a bot token; without the app's
 * credentials the scripted double connects in place — its channel rows
 * arrive through the workspace seed. Dispatch lives here with the adapters:
 * core never imports an emulated adapter directly.
 */
export async function connectSlackAccount(
  env: Pick<Env, 'slackClientId' | 'slackClientSecret'>,
  input: { code: string; redirectUri: string },
): Promise<SlackConnectExchange> {
  if (!env.slackClientId || !env.slackClientSecret) {
    const result = await createSlackDouble().connect();
    if (!result.ok) return result;
    return {
      ok: true,
      botToken: EMULATED_BOT_TOKEN,
      teamName: null,
      sharedChannelCount: result.sharedChannels,
      // The double's channels arrive through the workspace seed, not here.
      channels: [],
    };
  }
  const exchanged = await exchangeSlackCode(
    { clientId: env.slackClientId, clientSecret: env.slackClientSecret },
    { code: input.code, redirectUri: input.redirectUri },
  );
  if (!exchanged.ok) return { ok: false, reason: exchanged.reason };
  // Sa6qoabJ: the real connect discovers the bot's channels with the fresh
  // token, so the routing map and the card's shared-channel count are true
  // from the first message. A list Slack refuses refuses the connect —
  // storing a connection whose map is silently empty would reintroduce
  // exactly the gap this fixes, invisibly.
  const listed = await listSlackChannels({ botToken: exchanged.botToken });
  if (!listed.ok) {
    return {
      ok: false,
      reason: `Slack authorized the connection, but its shared channels could not be read (${listed.reason}). Nothing was connected. Try again from its card.`,
    };
  }
  return {
    ok: true,
    botToken: exchanged.botToken,
    teamName: exchanged.teamName || null,
    sharedChannelCount: listed.channels.length,
    channels: listed.channels,
  };
}

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/emulated; a real mode builds the chat.postMessage adapter on the
 * bot token the connect flow stored — without one there is no connection,
 * and the send path reports that honestly instead of this factory throwing
 * (a missing connection is a send failure, not a crash).
 */
export function createSlackConnector(
  mode: AdapterMode,
  emulated?: SlackConnector,
  options?: { botToken?: string },
): SlackConnector {
  if (mode === 'emulated') return emulated ?? createSlackDouble();
  if (!options?.botToken) {
    throw new AdapterNotImplementedError('Slack', mode);
  }
  return createSlackApiConnector({ botToken: options.botToken });
}
