import type {
  NotionConnector,
  NotionPage,
  NotionWorkspaceSnapshot,
} from '@/integrations/notion/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The Notion double: scripted help pages and internal notes, read-only
 * (W-55). There is nothing to write with, by construction.
 */

export interface NotionDoubleConfig {
  pages?: NotionPage[];
  lastSyncedAt?: string;
}

export interface NotionDouble extends NotionConnector {
  readonly switches: FaultSwitches;
}

const DEFAULT_LAST_SYNCED_AT = '2026-12-08T09:00:00.000Z';

function defaultPages(): NotionPage[] {
  return [
    {
      pageId: 'page-dark-mode',
      title: 'Roadmap: dark mode',
      lastSyncedAt: DEFAULT_LAST_SYNCED_AT,
    },
    {
      pageId: 'page-refunds',
      title: 'Help: refund policy',
      lastSyncedAt: DEFAULT_LAST_SYNCED_AT,
    },
    {
      pageId: 'page-import',
      title: 'Internal notes: import guide',
      lastSyncedAt: DEFAULT_LAST_SYNCED_AT,
    },
  ];
}

export function createNotionDouble(config: NotionDoubleConfig = {}): NotionDouble {
  const pages: NotionPage[] = config.pages ?? defaultPages();
  const lastSyncedAt = config.lastSyncedAt ?? DEFAULT_LAST_SYNCED_AT;
  const { gate, switches } = createFaultGate('Notion');

  return {
    switches,

    async getWorkspaceSnapshot(): Promise<NotionWorkspaceSnapshot> {
      await gate();
      return { pageCount: pages.length, lastSyncedAt };
    },

    async searchPages(query: string) {
      await gate();
      const needle = query.toLowerCase();
      return pages
        .filter((page) => page.title.toLowerCase().includes(needle))
        .map((page) => ({ ...page }));
    },
  };
}
