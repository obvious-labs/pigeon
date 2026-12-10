/**
 * Setup's data access: every SQL sentence the setup flow needs, scoped by
 * organizationId by construction (AGENTS.md, W-63). Core's service composes
 * these; route handlers never touch the db directly.
 */
import { and, asc, eq, sql } from 'drizzle-orm';

import { createHash, randomUUID } from 'node:crypto';

import type { AnyDb } from './types';
import { newestMembershipFirst } from './scoping';
import { connector, member, organization, pigeonhole, user, verification } from '@/db/schema';
import type { ConnectorKind } from '@/core/shared/enums';
import { CONNECTOR_KINDS } from '@/core/shared/enums';
import { honestConnectorState } from '@/core/shared/connector-state';

/** The fields the workspace-creation flow reads off the organization row. */
export type OrganizationRow = typeof organization.$inferSelect;
export type PigeonholeRow = typeof pigeonhole.$inferSelect;

export async function insertOrganization(
  db: AnyDb,
  input: { name: string; slug: string; supportAddress?: string; setupStep?: number },
): Promise<OrganizationRow> {
  const [row] = await db
    .insert(organization)
    .values({
      id: randomUUID(),
      name: input.name,
      slug: input.slug,
      supportAddress: input.supportAddress,
      setupStep: input.setupStep ?? 1,
    })
    .returning();
  if (!row) {
    throw new Error('The workspace row was not returned after insert.');
  }
  return row;
}

/** Adds a slug suffix until the unique index is satisfied. */
export async function firstFreeSlug(db: AnyDb, base: string): Promise<string> {
  let candidate = base;
  for (let n = 2; ; n += 1) {
    const taken = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, candidate))
      .limit(1);
    if (taken.length === 0) return candidate;
    candidate = `${base}-${n}`;
  }
}

export async function insertOwnerMember(
  db: AnyDb,
  input: { organizationId: string; userId: string },
): Promise<void> {
  await db.insert(member).values({
    id: randomUUID(),
    organizationId: input.organizationId,
    userId: input.userId,
    role: 'owner',
  });
}

/**
 * The organizations a user belongs to, newest membership first (OD-9 S-4,
 * decision 0020) — the first is theirs, the same rule getWorkspaceIdForUser
 * applies, so ensure's "existing" workspace and the shell's resolution can
 * never disagree.
 */
export async function listOrganizationsForUser(
  db: AnyDb,
  userId: string,
): Promise<OrganizationRow[]> {
  const rows = await db
    .select({ organization })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(...newestMembershipFirst());
  return rows.map((row) => row.organization);
}

export async function updateOrganization(
  db: AnyDb,
  organizationId: string,
  patch: Partial<{
    supportAddress: string;
    setupStep: number;
    setupPastMailChoices: string;
    setupFinishedAt: Date;
  }>,
): Promise<void> {
  await db.update(organization).set(patch).where(eq(organization.id, organizationId));
}

export async function insertPigeonholes(
  db: AnyDb,
  organizationId: string,
  holes: {
    name: string;
    nameKey: string;
    description: string;
    color: string;
    autonomy: string;
    sortOrder: number;
  }[],
): Promise<void> {
  await db.insert(pigeonhole).values(
    holes.map((hole) => ({
      id: randomUUID(),
      organizationId,
      ...hole,
    })),
  );
}

export async function listPigeonholes(db: AnyDb, organizationId: string): Promise<PigeonholeRow[]> {
  return db
    .select()
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, organizationId))
    .orderBy(asc(pigeonhole.sortOrder));
}

/**
 * The teammate the Partnerships suggestion names (W-47): the Feature
 * request hole's owner, because the suggestion files partnership pitches
 * with them. Null when the hole or its owner is gone, in which case the
 * banner's sentence names nobody and Add it creates an unowned hole.
 */
export async function featureRequestOwnerId(
  db: AnyDb,
  organizationId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ ownerId: pigeonhole.ownerId })
    .from(pigeonhole)
    .where(
      and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.nameKey, 'feature-request')),
    )
    .limit(1);
  return row?.ownerId ?? null;
}

export async function updatePigeonholeAutonomy(
  db: AnyDb,
  input: { organizationId: string; pigeonholeId: string; autonomy: string },
): Promise<void> {
  await db
    .update(pigeonhole)
    .set({ autonomy: input.autonomy })
    .where(
      and(
        eq(pigeonhole.organizationId, input.organizationId),
        eq(pigeonhole.id, input.pigeonholeId),
      ),
    );
}

export type ConnectorRow = typeof connector.$inferSelect;

/**
 * The workspace's connectors, connected of total, for the sidebar's Connectors
 * count (W-12, W-63). The total is the page's denominator (CK-8): the six
 * connectors every workspace can connect, so the sidebar's "1 of 6" and the
 * page's "1 of 6 connected" are the same number — never the count of saved
 * rows, which reads 1 of 1 on a fresh workspace.
 */
export async function countConnectors(
  db: AnyDb,
  organizationId: string,
  deployed = false,
): Promise<{ connected: number; total: number }> {
  const rows = await db
    .select({
      kind: connector.kind,
      state: connector.state,
      hasAccessToken: sql<boolean>`(${connector.accessToken} is not null)`,
      lastSyncedAt: connector.lastSyncedAt,
    })
    .from(connector)
    .where(eq(connector.organizationId, organizationId));
  const kinds = CONNECTOR_KINDS as readonly string[];
  // The same honest-state rule the Connectors page's cards render (item 4,
  // core/shared/connector-state) — CK-8's invariant: the sidebar's count
  // and the page's count are the same number, so a demoted Gmail row
  // cannot be counted Connected here and Needs attention there.
  const connected = rows.filter(
    (row) => honestConnectorState(row, deployed) === 'connected' && kinds.includes(row.kind),
  ).length;
  return { connected, total: kinds.length };
}

/** The workspace's connector rows, in kind order (the Ami screen's card). */
export async function listConnectors(db: AnyDb, organizationId: string): Promise<ConnectorRow[]> {
  return db
    .select()
    .from(connector)
    .where(eq(connector.organizationId, organizationId))
    .orderBy(connector.kind);
}

/** Upsert by (organization, kind) — the consent callback's write. */
export async function upsertConnector(
  db: AnyDb,
  input: {
    organizationId: string;
    kind: ConnectorKind;
    state: string;
    scopes?: string;
    externalAccount?: string;
    accessToken?: string;
    refreshToken?: string;
    accessTokenExpiresAt?: Date;
  },
): Promise<ConnectorRow> {
  const [row] = await db
    .insert(connector)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      kind: input.kind,
      state: input.state,
      scopes: input.scopes,
      externalAccount: input.externalAccount,
      accessToken: input.accessToken,
      refreshToken: input.refreshToken,
      accessTokenExpiresAt: input.accessTokenExpiresAt,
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
    })
    .returning();
  if (!row) {
    throw new Error('The connector row was not returned after upsert.');
  }
  return row;
}

/**
 * The one write a token refresh makes (2026-12-09): the new short-lived
 * access token and its expiry, on the one workspace's row for the kind.
 * The refresh token is never touched here — Google does not rotate it on
 * the refresh grant. Matching zero rows (the connector was disconnected
 * mid-flight) is a no-op, not an error.
 */
export async function updateConnectorToken(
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

export async function getConnector(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<ConnectorRow | undefined> {
  const rows = await db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)))
    .limit(1);
  return rows[0];
}

/**
 * The Gmail consent callback's identity guard (todo_Z9fgFlHU): before the
 * consented mailbox is stored, the callback checks whether its address
 * already belongs to a Pigeon user. The id comparison (not just existence)
 * is what lets a person connect their own mailbox — the same address as
 * their own sign-in — while a colleague's account is refused.
 */
export async function findUserIdByEmail(
  db: AnyDb,
  email: string,
): Promise<{ id: string } | undefined> {
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  return rows[0];
}

/**
 * Matches Better Auth's magic-link `storeToken: 'hashed'` key hasher:
 * unpadded base64url SHA-256 digest of the UTF-8 token.
 */
function hashMagicLinkToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('base64url');
}

/**
 * The dev-only test sign-in's single-use verification row (decision 0010):
 * the same shape the magic-link plugin's email flow writes — the SHA-256
 * base64url hash of the token in the identifier, the plugin's JSON record in
 * the value — so the checker's browser passes through the real verify
 * endpoint and gets a real session. The row is consumed on first use; every
 * sign-in mints a fresh one.
 */
export async function insertMagicLinkVerification(
  db: AnyDb,
  input: { token: string; email: string; name: string; expiresAt: Date },
): Promise<void> {
  await db.insert(verification).values({
    id: randomUUID(),
    identifier: `magic-link:${hashMagicLinkToken(input.token)}`,
    value: JSON.stringify({ type: 'magic-link', email: input.email, name: input.name }),
    expiresAt: input.expiresAt,
  });
}
