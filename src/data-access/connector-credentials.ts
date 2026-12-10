/**
 * Raw connector credential persistence.
 *
 * Only `src/core/connectors/credentials.ts` (enforced by ESLint) and database
 * maintenance scripts may import this module. Callers outside that seam read
 * non-secret connector metadata through `src/data-access/setup.ts`,
 * `src/data-access/connectors.ts`, and `src/data-access/inbox.ts`.
 */
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { ConnectorKind } from '@/core/shared/enums';
import { connector } from '@/db/schema';
import type { AnyDb } from './types';

/** Stored credential fields for a single workspace connector row. */
export type ConnectorCredentialRow = {
  id: string;
  organizationId: string;
  kind: ConnectorKind;
  state: string;
  accessToken: string | null;
  refreshToken: string | null;
  accessTokenExpiresAt: Date | null;
};

/** Stored Slack bot token row across connected workspaces (channel join arbitration). */
export type ConnectedSlackCredentialRow = {
  id: string;
  organizationId: string;
  accessToken: string | null;
};

/** The connection values a connect flow records on the row. */
export type ConnectorConnectionValues = {
  state: string;
  scopes?: string | null;
  externalAccount?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  widgetKey?: string | null;
  connectedById?: string | null;
};

/**
 * Reads the stored credential columns for one workspace connector, or undefined
 * when no row exists for that `(organizationId, kind)`.
 */
export async function getConnectorCredentials(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<ConnectorCredentialRow | undefined> {
  const rows = await db
    .select({
      id: connector.id,
      organizationId: connector.organizationId,
      kind: connector.kind,
      state: connector.state,
      accessToken: connector.accessToken,
      refreshToken: connector.refreshToken,
      accessTokenExpiresAt: connector.accessTokenExpiresAt,
    })
    .from(connector)
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)))
    .limit(1);
  return rows[0];
}

/**
 * Every connected Slack connector across workspaces, with its stored token:
 * the join handler probes these tokens with `conversations.info` to arbitrate
 * which workspace a newly joined channel belongs to. Unscoped by necessity —
 * a Slack event names a channel, not a workspace — and reads only connector rows.
 */
export async function listConnectedSlackCredentials(
  db: AnyDb,
): Promise<ConnectedSlackCredentialRow[]> {
  return db
    .select({
      id: connector.id,
      organizationId: connector.organizationId,
      accessToken: connector.accessToken,
    })
    .from(connector)
    .where(and(eq(connector.kind, 'slack'), eq(connector.state, 'connected')));
}

/**
 * The connect flow's upsert: the row is written whole, and a reconnect
 * replaces every stored credential field (`accessToken`, `refreshToken`,
 * `accessTokenExpiresAt`) so stale values from an earlier connection cannot
 * survive a fresh one.
 */
export async function upsertConnectedConnector(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
  values: ConnectorConnectionValues,
): Promise<void> {
  await db
    .insert(connector)
    .values({
      id: randomUUID(),
      organizationId,
      kind,
      state: values.state,
      scopes: values.scopes ?? null,
      externalAccount: values.externalAccount ?? null,
      accessToken: values.accessToken ?? null,
      refreshToken: values.refreshToken ?? null,
      accessTokenExpiresAt: values.accessTokenExpiresAt ?? null,
      widgetKey: values.widgetKey ?? null,
      connectedById: values.connectedById ?? null,
      lastSyncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [connector.organizationId, connector.kind],
      set: {
        state: values.state,
        scopes: values.scopes ?? null,
        externalAccount: values.externalAccount ?? null,
        accessToken: values.accessToken ?? null,
        refreshToken: values.refreshToken ?? null,
        accessTokenExpiresAt: values.accessTokenExpiresAt ?? null,
        widgetKey: values.widgetKey ?? null,
        connectedById: values.connectedById ?? null,
        lastSyncedAt: new Date(),
      },
    });
}

/**
 * Upsert by `(organizationId, kind)` for OAuth consent flows (Gmail) where
 * a re-consent may omit a new refresh token (`refreshToken: undefined`) and
 * must preserve the stored refresh token unless explicitly replaced or nulled.
 */
export async function upsertConnector(
  db: AnyDb,
  input: {
    organizationId: string;
    kind: ConnectorKind;
    state: string;
    scopes?: string | null;
    externalAccount?: string | null;
    accessToken?: string | null;
    refreshToken?: string | null;
    accessTokenExpiresAt?: Date | null;
  },
): Promise<void> {
  await db
    .insert(connector)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      kind: input.kind,
      state: input.state,
      scopes: input.scopes ?? null,
      externalAccount: input.externalAccount ?? null,
      accessToken: input.accessToken ?? null,
      refreshToken: input.refreshToken ?? null,
      accessTokenExpiresAt: input.accessTokenExpiresAt ?? null,
      lastSyncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [connector.organizationId, connector.kind],
      set: {
        state: input.state,
        scopes: input.scopes,
        externalAccount: input.externalAccount,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
        lastSyncedAt: new Date(),
      },
    });
}

/**
 * Updates the short-lived access token and its expiry after a token refresh.
 * Leaves `refreshToken` untouched. Matching zero rows (disconnected mid-flight)
 * is a no-op.
 */
export async function updateConnectorAccessToken(
  db: AnyDb,
  input: {
    organizationId: string;
    kind: ConnectorKind;
    accessToken: string;
    accessTokenExpiresAt: Date;
  },
): Promise<void> {
  await db
    .update(connector)
    .set({
      accessToken: input.accessToken,
      accessTokenExpiresAt: input.accessTokenExpiresAt,
      lastSyncedAt: new Date(),
    })
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)));
}

/**
 * Overwrites only the stored access-token value for one connector row,
 * leaving expiry and sync bookkeeping untouched. The credential fault
 * switch (core/connectors/credential-faults.ts) uses it to corrupt a
 * stored ciphertext; nothing else writes through it.
 */
export async function overwriteConnectorAccessToken(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind; accessToken: string },
): Promise<void> {
  await db
    .update(connector)
    .set({ accessToken: input.accessToken })
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)));
}
