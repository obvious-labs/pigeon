/**
 * The starter-tap flock cleanup CLI (Dec 10 retest of #220, todo_raGWGBlU).
 *
 * What it does: finds every in-the-air flock whose members wrote nothing
 * — every incoming message in every member conversation is a tapped
 * starter, the chat widget's own words — and deletes those flock rows.
 * The delete is the domain's own cascade: flock_member, Return flight,
 * its events and notes, any linked issue and any updates all go with the
 * flock row (each references flock with onDelete 'cascade'); the hunch's
 * flockId is set null, so the hunch stays open and, with the same-day
 * code change in src/core/flocks/hunches.ts, "Make it a flock" refuses
 * to rebuild it. The visitors' conversations and messages are never
 * touched. A flock with even one written message is left alone.
 *
 * Safe by construction: a dry run by default, printing exactly what it
 * would delete; pass --apply to delete. Every run prints one line per
 * flock with its id, title, organization and member count — the record
 * of what changed.
 *
 * Recipe:
 *   DATABASE_URL=<the db url> pnpm tsx scripts/db/disband-starter-tap-flocks.ts
 *   DATABASE_URL=<the db url> pnpm tsx scripts/db/disband-starter-tap-flocks.ts --apply
 */
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { getEnv } from '@/env';
import { isWidgetStarterTap } from '@/core/conversations/widget-starters';
import { listFlockMembers, listFlocks } from '@/data-access/flocks';
import * as schema from '@/db/schema';

const apply = process.argv.includes('--apply');

const raw = postgres(getEnv().databaseUrl, { max: 1 });
const db = drizzle(raw, { schema });

// listFlocks is organization-scoped; walk every organization's flocks one
// org at a time, so nothing is judged outside its own workspace.
const orgs = await db.select({ id: schema.organization.id }).from(schema.organization);
let deleted = 0;
for (const org of orgs) {
  const flocks = (await listFlocks(db, org.id)).filter(
    (row) => row.flock.status === 'in_the_air',
  );
  for (const { flock, memberCount } of flocks) {
    const members = await listFlockMembers(db, org.id, flock.id);
    let written = false;
    for (const member of members) {
      const messages = await db
        .select({ channel: schema.message.channel, body: schema.message.body })
        .from(schema.message)
        .where(
          and(
            eq(schema.message.conversationId, member.conversationId),
            eq(schema.message.direction, 'incoming'),
          ),
        );
      if (messages.some((m) => !(m.channel === 'chat' && isWidgetStarterTap(m.body)))) {
        written = true;
        break;
      }
    }
    if (written) {
      process.stdout.write(
        `keep ${flock.id} "${flock.title}" org=${org.id}: written evidence found\n`,
      );
      continue;
    }
    process.stdout.write(
      `${apply ? 'DELETE' : 'would delete'} ${flock.id} "${flock.title}" org=${org.id} members=${memberCount}: starter taps only\n`,
    );
    if (apply) {
      await db.delete(schema.flock).where(eq(schema.flock.id, flock.id));
      deleted += 1;
    }
  }
}
await raw.end();
process.stdout.write(`done: ${deleted} flock(s) deleted\n`);
if (!apply) {
  process.stdout.write('dry run only; pass --apply to delete\n');
}
