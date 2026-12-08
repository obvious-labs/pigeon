/**
 * The chat widget connector (decision 0008): the chat appears only on sites
 * the workspace allowed, and only with a key (C-10).
 */

export type ChatAuthorization =
  { allowed: true; siteId: string } | { allowed: false; reason: string };

export interface ChatWidgetConnector {
  checkSite(siteId: string, widgetKey: string | undefined): Promise<ChatAuthorization>;
}
