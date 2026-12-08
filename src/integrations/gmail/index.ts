import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createGmailDouble } from '@/test-support/gmail-double';
import type { GmailConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support; the real Gmail adapter arrives with its connection package.
 */
export function createGmailConnector(mode: AdapterMode, emulated?: GmailConnector): GmailConnector {
  if (mode === 'emulated') return emulated ?? createGmailDouble();
  throw new AdapterNotImplementedError('Gmail', mode);
}
