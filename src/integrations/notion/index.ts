import { CredentialModeError } from '../errors';
import { type AdapterMode } from '../modes';
import { createNotionDouble } from '@/emulated/notion-double';
import { countSharedNotionPages, searchNotionPages } from './real';
import type { NotionConnector } from './types';

export interface NotionConnectorOptions {
  /** The workspace's Notion OAuth token, stored at connect time. */
  accessToken?: string;
  /** Offline transport for tests. */
  fetchImpl?: typeof fetch;
}

/**
 * Mode dispatch (decision 0008, live adapter per decision 0019): emulated
 * is the default everywhere but a deployed environment. The emulated
 * connector is the scripted double from src/emulated — read-only (W-55).
 * A real mode builds the read-only adapter on the OAuth token the connect
 * callback stored; without one there is no connection to read from.
 */
export function createNotionConnector(
  mode: AdapterMode,
  emulated?: NotionConnector,
  options?: NotionConnectorOptions,
): NotionConnector {
  if (mode === 'emulated') return emulated ?? createNotionDouble();
  if (!options?.accessToken) {
    throw new CredentialModeError(
      'The real Notion adapter needs the connection token the callback stored. ' +
        'Connect Notion again to record one.',
    );
  }
  return createRealNotionConnector({
    accessToken: options.accessToken,
    fetchImpl: options.fetchImpl,
  });
}

/**
 * The real Notion adapter (decision 0019): read-only, W-55's own words —
 * Pigeon never changes anything in Notion. The only outbound call is the
 * search endpoint (a query), so the scope is the implementation: there is
 * no method here that could write.
 */
function createRealNotionConnector(options: {
  accessToken: string;
  fetchImpl?: typeof fetch;
}): NotionConnector {
  return {
    async getWorkspaceSnapshot() {
      const { pageCount } = await countSharedNotionPages({
        accessToken: options.accessToken,
        fetchImpl: options.fetchImpl,
      });
      return { pageCount, lastSyncedAt: new Date().toISOString() };
    },

    async searchPages(query: string) {
      // The double's searchPages filters scripted pages by title; the real
      // adapter asks Notion's search endpoint for the same shape. Query is
      // passed through; only page objects come back.
      return searchNotionPages({
        accessToken: options.accessToken,
        query,
        fetchImpl: options.fetchImpl,
      });
    },
  };
}
