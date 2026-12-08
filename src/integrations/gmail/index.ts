import { CredentialModeError } from '../errors';
import { type AdapterMode } from '../modes';
import { createGmailDouble } from '@/test-support/gmail-double';
import { createGmailApiConnector } from './api';
import type { GmailConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support; the real connector is the Gmail REST adapter, driven by
 * the consent token the callback stored (W-7).
 */
export function createGmailConnector(
  mode: AdapterMode,
  emulated?: GmailConnector,
  options?: { accessToken?: string },
): GmailConnector {
  if (mode === 'emulated') return emulated ?? createGmailDouble();
  if (!options?.accessToken) {
    throw new CredentialModeError(
      'The real Gmail adapter needs the consent token the connector callback stored. ' +
        'Connect Gmail again to mint one.',
    );
  }
  return createGmailApiConnector({ accessToken: options.accessToken });
}
