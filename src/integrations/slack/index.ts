import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createSlackDouble } from '@/test-support/slack-double';
import { createSlackApiConnector } from './api';
import type { SlackConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support; a real mode builds the chat.postMessage adapter on the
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
