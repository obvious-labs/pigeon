/**
 * The Bird Seed demo workspace builder's shared pieces (Q-6): the summary
 * shape, the pure time and name helpers, the driver-agnostic row unwrapper
 * and the truncate. Split out of seedWorkspace.ts per the audit's
 * oversized-modules table; every export keeps its signature.
 */
import { sql } from 'drizzle-orm';

import type { AnyDb } from '@/data-access/types';

export const ORGANIZATION_ID = 'org-birdseed';

export interface SeedSummary {
  organization: string;
  users: number;
  pigeonholes: number;
  customers: number;
  conversations: number;
  messages: number;
  drafts: number;
  flocks: number;
  flockMembers: number;
  connectors: number;
  activityEntries: number;
  feedbackNotes: number;
}

// --- small pure helpers ------------------------------------------------------

/** Parse a fixed ISO timestamp so every seeded time is deterministic. */
export function at(iso: string): Date {
  return new Date(iso);
}

/**
 * The demo's one live-clock-dependent time: queue membership reads
 * `snoozedUntil` against now (W-17), so a fixed date goes stale the moment
 * the wall clock passes it — the W-12 count reads 62 on every fresh seed
 * after that (found 2026-12-09 09:20 UTC). Keep the demo's semantics
 * ("snoozed until 9 AM UTC") and roll the pinned date forward whole days
 * until it is again in the future; every other seeded time stays fixed.
 */
export function snoozeAt(iso: string, now: Date): Date {
  const target = at(iso);
  while (target <= now) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target;
}

/** A timestamp on the demo day, at whole hours and minutes UTC. */
export function onDay(day: string, hours: number, minutes = 0): Date {
  return new Date(
    `${day}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00Z`,
  );
}

const FIRST_NAMES = [
  'Marta',
  'Ivan',
  'Priya',
  'Diego',
  'Sana',
  'Lena',
  'Omar',
  'Nina',
  'Tomas',
  'Ruth',
  'Jules',
  'Karin',
  'Petra',
  'Silas',
  'Noor',
  'Elias',
  'Maeve',
  'Bruno',
  'Talia',
  'Hugo',
  'Freya',
  'Dario',
  'Solveig',
  'Mateo',
];
const LAST_NAMES = [
  'Hartley',
  'Voss',
  'Marchetti',
  'Ostrowski',
  'Delacroix',
  'Bergstrom',
  'Nakamura',
  'Whitfield',
  'Osei',
  'Kowalczyk',
  'Ferreira',
  'Lindgren',
  'Amari',
  'Novacek',
  'Castellane',
  'Ivarsson',
];

/** A deterministic, unique name for generated customer number i. */
export function generatedName(i: number): string {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${first} ${last}`;
}

export function customerEmail(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@customer.example`;
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** A Record lookup that fails loudly instead of seeding undefined (noUncheckedIndexedAccess). */
export function lookup<T>(map: Record<string, T>, key: string, what: string): T {
  const value = map[key];
  if (value === undefined) {
    throw new Error(`seed data is missing an entry for ${what} ${key}`);
  }
  return value;
}

/** Pick list[i modulo length], failing loudly on an empty list. */
export function pickEvery<T>(list: T[], i: number): T {
  const value = list[i % list.length];
  if (value === undefined) {
    throw new Error('seed data list must not be empty');
  }
  return value;
}

/**
 * Unwrap the rows of a raw `db.execute` result. The two drivers disagree on
 * the shape: PGlite resolves to `{ rows }`, postgres-js to the row array
 * itself (a RowList). Normalizing here keeps truncateAll driver-agnostic.
 */
export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) {
    return result as T[];
  }
  const wrapped = result as { rows?: unknown } | null | undefined;
  if (Array.isArray(wrapped?.rows)) {
    return wrapped.rows as T[];
  }
  throw new Error('db.execute returned an unrecognized result shape');
}

/** Wipe every table, so a reset puts any workspace back in seconds. */
export async function truncateAll(db: AnyDb): Promise<void> {
  const result = await db.execute(sql`select tablename from pg_tables where schemaname = 'public'`);
  const tables = rowsOf<{ tablename: string }>(result).map((r) => `"${r.tablename}"`);
  if (tables.length === 0) {
    return;
  }
  await db.execute(sql.raw(`truncate table ${tables.join(', ')} cascade`));
}
