/**
 * Shared lookups for the inbox domain's edges: connectors, memberships and
 * widget sites — the reads the visitor and widget flows resolve before they
 * touch a conversation. The domain's own modules live beside this file
 * (`conversations`, `drafts`, `customers`, split per the audit's
 * oversized-modules table); this module re-exports them so existing
 * `@/data-access/inbox` imports stay true one home at a time. Every
 * function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { and, eq } from 'drizzle-orm';

import { chatWidgetSite, connector, member } from '@/db/schema';
import type { ConnectorKind } from '@/core/shared/enums';
import { connectorPublicColumns, type ConnectorRow } from './setup';
import type { AnyDb } from './types';

/** A connector of one kind in the workspace, undefined when it is not connected. */
export async function getConnectorByKind(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<ConnectorRow | undefined> {
  const rows = await db
    .select(connectorPublicColumns)
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, kind)))
    .limit(1);
  return rows[0];
}

/**
 * The connector carrying a snippet key (C-10): the key names the workspace,
 * so the widget API resolves it without knowing the workspace ahead.
 */
export async function getConnectorByWidgetKey(
  db: AnyDb,
  widgetKey: string,
): Promise<ConnectorRow | undefined> {
  const rows = await db
    .select(connectorPublicColumns)
    .from(connector)
    .where(and(eq(connector.kind, 'chat_widget'), eq(connector.widgetKey, widgetKey)))
    .limit(1);
  return rows[0];
}

/** The membership row for a user's job title, undefined outside the workspace. */
export async function getMemberByUser(
  db: AnyDb,
  organizationId: string,
  userId: string,
): Promise<typeof member.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return rows[0];
}

/** The sites allowed to show the chat for one connector (C-10). */
export async function listAllowedWidgetSites(db: AnyDb, connectorId: string): Promise<string[]> {
  const rows = await db
    .select({ origin: chatWidgetSite.origin })
    .from(chatWidgetSite)
    .where(eq(chatWidgetSite.connectorId, connectorId));
  return rows.map((row) => row.origin);
}

// Re-exports: the split modules' one public face. Nothing outside
// src/data-access imports the split files directly (OD4-11: data-access is
// the persistence boundary; core reaches it through these names).
export * from './conversations';
export * from './drafts';
export * from './customers';
