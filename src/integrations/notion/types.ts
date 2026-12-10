/**
 * The Notion connector (decision 0008): read-only (W-55). No method on this
 * interface can change anything in Notion — the scope is the type.
 */

export interface NotionPage {
  pageId: string;
  title: string;
  /** The page's own Notion URL, when the search response carried one. */
  url?: string;
  lastSyncedAt: string;
}

export interface NotionWorkspaceSnapshot {
  pageCount: number;
  lastSyncedAt: string;
}

export interface NotionConnector {
  getWorkspaceSnapshot(): Promise<NotionWorkspaceSnapshot>;
  searchPages(query: string): Promise<NotionPage[]>;
}
