/**
 * The tap-only hunch cleanup CLI (Dec 10 retest of #257, todo_0Sr4GDtC).
 *
 * What it does: finds every OPEN hunch whose sample still holds no
 * written evidence for the hunch's own fingerprint — every incoming
 * message in every sampled conversation is either a tapped starter (the
 * chat widget's own words) or written words that fingerprint to a
 * DIFFERENT problem — and dismisses those hunch rows. This is the
 * #257 render rule applied to existing rows: a conversation that
 * entered a sample through its tap may later accumulate unrelated
 * written chat, and #257's render filter (any written message in the
 * sample) wrongly let those later words vouch for the tap-only hunch.
 * The one classifier is shared: hunchHasWrittenEvidenceForFingerprint
 * in src/core/flocks/hunches.ts, the same function the banner's render
 * decision uses, so read and cleanup can never disagree.
 *
 * Nothing else is touched: a hunch with written evidence for its
 * fingerprint stays open; the visitors' conversations and messages are
 * never touched; flocks are never touched.
 *
 * Safe by construction: a dry run by default, printing exactly what it
 * would dismiss; pass --apply to dismiss. Every run prints one line per
 * hunch with its id, fingerprint, organization and sample size — the
 * record of what changed.
 *
 * Recipe:
 *   DATABASE_URL=<the db url> pnpm tsx scripts/db/dismiss-tap-only-hunches.ts
 *   DATABASE_URL=<the db url> pnpm tsx scripts/db/dismiss-tap-only-hunches.ts --apply
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { getEnv } from '@/env';
import { hunchHasWrittenEvidenceForFingerprint } from '@/core/flocks/hunches';
import { listOpenHunches, dismissHunch } from '@/data-access/flocks';
import * as schema from '@/db/schema';

const apply = process.argv.includes('--apply');

const raw = postgres(getEnv().databaseUrl, { max: 1 });
const db = drizzle(raw, { schema });

// Both helpers are organization-scoped; walk every organization's
// hunches one org at a time, so nothing is judged outside its own
// workspace.
const orgs = await db.select({ id: schema.organization.id }).from(schema.organization);
let dismissed = 0;
for (const org of orgs) {
  const hunches = await listOpenHunches(db, org.id);
  for (const hunch of hunches) {
    if (await hunchHasWrittenEvidenceForFingerprint(db, org.id, hunch)) {
      process.stdout.write(
        `keep ${hunch.id} fp="${hunch.fingerprint}" org=${org.id}: written evidence for its fingerprint\n`,
      );
      continue;
    }
    process.stdout.write(
      `${apply ? 'DISMISS' : 'would dismiss'} ${hunch.id} fp="${hunch.fingerprint}" org=${org.id} sample=${hunch.sampleSize}: tap-only sample\n`,
    );
    if (apply) {
      const dismissedRow = await dismissHunch(db, {
        organizationId: org.id,
        hunchId: hunch.id,
      });
      if (!dismissedRow) {
        throw new Error(`Hunch ${hunch.id} was not found to dismiss`);
      }
      dismissed += 1;
    }
  }
}
await raw.end();
process.stdout.write(`done: ${dismissed} hunch(s) dismissed\n`);
if (!apply) {
  process.stdout.write('dry run only; pass --apply to dismiss\n');
}
