import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createSlackDouble } from '@/test-support/slack-double';
import type { SlackConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support; the real Slack adapter arrives with its connection package.
 */
export function createSlackConnector(mode: AdapterMode, emulated?: SlackConnector): SlackConnector {
  if (mode === 'emulated') return emulated ?? createSlackDouble();
  throw new AdapterNotImplementedError('Slack', mode);
}
