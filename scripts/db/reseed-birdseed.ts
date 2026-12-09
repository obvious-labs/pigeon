/**
 * The workspace-scoped reseed CLI (the scoped variant of `pnpm db:reset`).
 *
 * This is NOT `pnpm db:reset` and must never replace it: db:reset truncates
 * every table and stays forbidden against the shared production Neon
 * (docs/BUILD-NOTES.md). This command does the narrow thing the build owner
 * sanctioned on 2026-12-09: remove only org-birdseed's rows and re-seed that
 * one workspace in the same transaction, leaving every other workspace's
 * data untouched.
 *
 * Recipe:
 *   DATABASE_URL=<the db url> pnpm tsx scripts/db/reseed-birdseed.ts
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { getEnv } from '@/env';
import * as schema from '@/db/schema';
import { reseedDemoWorkspace } from '@/db/seed/reseedDemo';

const raw = postgres(getEnv().databaseUrl, { max: 1 });
const db = drizzle(raw, { schema });

const summary = await reseedDemoWorkspace(db);
await raw.end();

const parts = Object.entries(summary).map(([k, v]) => `${k}=${String(v)}`);
process.stdout.write(`reseeded org-birdseed: ${parts.join(', ')}\n`);
