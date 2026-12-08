import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { getEnv } from '@/env';

// Runs on deploy before `next build` (see vercel.ts) and by `pnpm db:migrate`.
const sql = postgres(getEnv().databaseUrl, { max: 1 });
await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
await sql.end();
process.stdout.write('migrations applied\n');
