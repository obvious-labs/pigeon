/**
 * The workspace-scoped reseed (Q-6's checker mechanism, scoped variant).
 *
 * `resetWorkspace` truncates every table, which is the right mechanism on a
 * disposable database and the wrong one on the shared production Neon: the
 * production demo database carries other live workspaces (the T2 checkers'
 * workspaces and real customer sessions), and BUILD-NOTES forbids db:reset
 * there. When the build owner sanctions a demo reseed on production, this
 * function does the narrow thing instead: it removes only org-birdseed's
 * rows and re-seeds that one workspace, leaving every other workspace's
 * data untouched.
 *
 * Safety rails:
 *   - Preflight refuses to run unless the demo organization exists with the
 *     expected slug, and unless no seed user (usr-*) belongs to any other
 *     workspace.
 *   - The deletes and the re-seed run in ONE transaction: either the whole
 *     scoped reseed lands or nothing changes.
 *   - The organization row's ON DELETE CASCADE removes every org-scoped row
 *     (the schema's uniform convention); the seed users are deleted first,
 *     guarded against membership in any other workspace.
 */
import { sql } from 'drizzle-orm';

import { seedWorkspace } from './seedWorkspace';

export const DEMO_ORGANIZATION_ID = 'org-birdseed';
const DEMO_SLUG = 'bird-seed';

/**
 * Remove only the demo workspace's rows and seed it again, in one
 * transaction. Every other workspace in the same database is untouched.
 *
 * `deployedConnectors` passes through to seedWorkspace (GH-1): run against
 * a deployed database (preview, production), pass true so the seeded
 * GitHub row is written not_connected instead of claiming the fictional
 * birdseed/app connection. The default false keeps the emulated demo draw
 * for CI, venues and local databases.
 */
export async function reseedDemoWorkspace(
  db: Parameters<typeof seedWorkspace>[0],
  opts?: { deployedConnectors?: boolean },
) {
  // Preflight (read-only): the demo org must exist with the expected slug,
  // and no seed user may belong to any other workspace.
  const orgRows = await db.execute(
    sql`select id, slug from organization where id = ${DEMO_ORGANIZATION_ID}`,
  );
  const org = ((await rowsOfResult(orgRows)) as Array<{ id: string; slug: string }>)[0];
  if (!org || org.slug !== DEMO_SLUG) {
    throw new Error(
      `preflight failed: organization ${DEMO_ORGANIZATION_ID} not found (or slug mismatch) — refusing to run`,
    );
  }
  const strayResult = await db.execute(
    sql`select count(*)::int as n from "member" m where m.user_id like 'usr-%'
        and exists (select 1 from "member" other
                    where other.user_id = m.user_id and other.organization_id <> ${DEMO_ORGANIZATION_ID})`,
  );
  const strayCount = ((await rowsOfResult(strayResult)) as Array<{ n: number }>)[0]?.n ?? -1;
  if (strayCount !== 0) {
    throw new Error(
      `preflight failed: ${strayCount} seed user(s) also belong to another workspace — refusing to run`,
    );
  }

  // The scoped reseed: one transaction, org-scoped deletes only.
  return db.transaction(async (tx) => {
    // Seed users first (their sessions and accounts cascade from the user
    // row); the guard above proved none of them belongs elsewhere.
    await tx.execute(
      sql`delete from "user" where id like 'usr-%' and not exists (
            select 1 from "member" m
            where m.user_id = "user".id and m.organization_id <> ${DEMO_ORGANIZATION_ID})`,
    );
    // Everything else in the workspace cascades from the organization row —
    // except conversation's RESTRICT keys (pigeonhole_id, customer_id), so
    // the conversations go first and cascade their own children (messages,
    // drafts, facts, decisions, handoffs, loop-ins, flock members, and the
    // per-conversation activity entries).
    await tx.execute(sql`delete from conversation where organization_id = ${DEMO_ORGANIZATION_ID}`);
    await tx.execute(sql`delete from organization where id = ${DEMO_ORGANIZATION_ID}`);
    return seedWorkspace(tx, opts);
  });
}

/** Unwrap a raw `db.execute` result (the two drivers disagree on the shape). */
async function rowsOfResult(result: unknown): Promise<unknown[]> {
  if (Array.isArray(result)) {
    return result;
  }
  const wrapped = result as { rows?: unknown } | null | undefined;
  if (Array.isArray(wrapped?.rows)) {
    return wrapped.rows;
  }
  throw new Error('db.execute returned an unrecognized result shape');
}
