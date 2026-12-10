/**
 * The seed and reset command line (Q-6, decision 0010).
 *
 * Recipe a stranger can follow:
 *
 *   1. Point DATABASE_URL (src/env.ts) at an empty disposable Postgres
 *      database. Never production.
 *   2. `pnpm db:seed` applies every Drizzle migration, then writes the
 *      Bird Seed demo workspace: the five-person team at one organization,
 *      eight pigeonholes, six connected connectors (Gmail, Slack, Stripe,
 *      Notion, GitHub, widget), 210 conversations (61 open in the seven
 *      queues per W-12, 64 shooed, one snoozed, 84 already answered from
 *      flocks and history), six Ami drafts waiting for review, three
 *      Needs a human handoffs, five flocks (three in the air, two landed,
 *      78 members), 201 customers, the Flock plan at $145.00 a month with
 *      three paid invoices, and Ami's activity trail. Fixed dates anchor
 *      the demo to December 8, 2026, so every run is identical.
 *   3. `pnpm db:reset` puts the workspace back to that exact state in
 *      seconds: wipe every table, migrate, seed again. Run it on demand
 *      at the end of a demo or checker walk.
 *
 * Both commands are safe to run on demand, outside production; the demo
 * database is disposable by design.
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

import { getEnv } from '@/env';
import * as schema from '@/db/schema';
import { resetWorkspace, seedWorkspace } from './seedWorkspace';

const mode = process.argv[2] ?? 'seed';
if (mode !== 'seed' && mode !== 'reset') {
  process.stderr.write(`usage: tsx src/db/seed/cli.ts <seed|reset>\n`);
  process.exit(1);
}

const sql = postgres(getEnv().databaseUrl, { max: 1 });
const db = drizzle(sql, { schema });
await migrate(db, { migrationsFolder: 'drizzle' });
// GH-1 (todo_OYwI6hF9): the connector draw is mode-aware. This CLI is
// documented for disposable databases, but if it is ever pointed at a
// deployed one the GitHub row must not claim the fictional birdseed/app
// connection. Inline the two-line deployed check (this layer cannot import
// core/shared); the source of truth is isDeployedAppEnv in
// src/core/shared/connector-state.ts.
const deployedConnectors = getEnv().appEnv === 'preview' || getEnv().appEnv === 'production';
const summary =
  mode === 'reset'
    ? await resetWorkspace(db, { deployedConnectors })
    : await seedWorkspace(db, { deployedConnectors });
await sql.end();

process.stdout.write(
  [
    `seeded ${summary.organization}`,
    `${summary.users} team members`,
    `${summary.pigeonholes} pigeonholes`,
    `${summary.connectors} connectors`,
    `${summary.conversations} conversations (${summary.flockMembers} flock members)`,
    `${summary.drafts} drafts`,
    `${summary.flocks} flocks`,
    `${summary.customers} customers`,
    `${summary.activityEntries} activity entries`,
  ].join(', '),
);
process.stdout.write('\n');
