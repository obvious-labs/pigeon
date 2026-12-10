import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';

import { getEnv } from '@/env';

import { applyMigrations } from './migrator';

// Runs on deploy before `next build` (see vercel.ts) and by `pnpm db:migrate`.
const sql = postgres(getEnv().databaseUrl, { max: 1 });
const applied = await applyMigrations(
  drizzle(sql),
  readMigrationFiles({ migrationsFolder: 'drizzle' }),
);
await sql.end();
process.stdout.write(
  applied.length === 0
    ? 'migrations applied\n'
    : `migrations applied: ${applied.length} (${applied.join(', ')})\n`,
);
