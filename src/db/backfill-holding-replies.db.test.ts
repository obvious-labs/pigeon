import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';

import { applyMigrations } from './migrator';

import { conversation, customer, handoff, message, pigeonhole } from '@/db/schema';
import { buildConversation, buildCustomer, buildPigeonhole } from '@/testing/factories';

/**
 * Repair migration 0030 vs PR #249's partial production result.
 *
 * 0028 added `message.is_holding_reply` DEFAULT false with no backfill, so
 * every holding line written before the flag existed still read as a normal
 * Ami send — production rows showed the green "Sent by Ami" chip (the
 * unbackfilled status chip) next to the solid "Ami stepped back" chip (the
 * handoff reason chip), and the status chip's orange mapping never rendered.
 * Fresh rows double-render too: the flag reads true, so the status chip says
 * "Ami stepped back" (orange) while the ami_stepped_back reason chip repeats
 * the same words beside it (solid) — two stepped-back chips on one row. The
 * fix is age-independent: one chip per row, whatever the message's date.
 *
 * The backfill joins the reply to its handoff note by the body — the join
 * the answered-alone stat already trusts (W-8): the note and the reply are
 * written in one transaction and both pair the bodies exactly, so the body
 * is the honest marker the missing column can be rebuilt from.
 *
 * The harness reproduces the pre-flag state faithfully: schema built
 * through 0027 (a temp copy of drizzle/ with the journal truncated), then
 * the legacy holding line, a real Ami send, and the fresh-flagged row
 * seeded — the state production's deploy will carry.
 */

/** The holding line as production's legacy rows carry it — the pre-revert
 *  wording the 0030 backfill must still pair and flag. */
const HOLDING_LINE_COPY =
  'Hi, thanks for writing in. I’ve passed your message to the team, and a person will answer within one business day.';

/** A drizzle folder copy whose journal stops before an index (prod-before-0028). */
function truncatedDrizzleFolder(maxIdx: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'drizzle-backfill-holding-'));
  cpSync('drizzle', dir, { recursive: true });
  const journalPath = join(dir, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= maxIdx);
  writeFileSync(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

describe('migration 0030: backfill the holding-line flag the first pass never wrote', () => {
  let db: PgliteDatabase;
  let client: PGlite;
  let truncatedFolder: string;
  // Conversation ids seeded before the migration runs.
  let legacyId: string; // holding line pre-0028 — the incident row
  let sendId: string; // a real Ami send the backfill must not touch

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client);
    // Production state before the flag shipped: schema through 0027.
    truncatedFolder = truncatedDrizzleFolder(27);
    await migrate(db, { migrationsFolder: truncatedFolder });

    // Raw SQL, not a drizzle insert: the current schema names every
    // organization column, including ami_reading (issue #333, migration
    // 0033), which the pre-0028 database does not have yet, and a drizzle
    // insert cannot omit them. The migration under test does not read the
    // newer columns, so the seed names only the columns the legacy schema
    // actually carries.
    const orgId = randomUUID();
    await db.execute(sql`
      insert into "organization" ("id", "name", "slug")
      values (${orgId}, 'Bird Seed', 'bird-seed')
    `);
    const holeRows = await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId, nameKey: 'needs-a-human' }))
      .returning();
    const holeId = holeRows[0]!.id;
    const customerRows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    const customerId = customerRows[0]!.id;

    // The incident: Ami's holding line, written before the flag existed.
    // 0028 (applied next) adds the column at its false default.
    const legacyRows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          handoffReason: 'ami_stepped_back',
        }),
      )
      .returning();
    legacyId = legacyRows[0]!.id;
    // Raw SQL, not a drizzle insert: the current schema knows the
    // is_holding_reply column, the pre-0028 database does not, and a
    // drizzle insert names every column the schema has. A legacy row
    // cannot carry the flag anyway — it predates it.
    await db.execute(sql`
      insert into "message" ("id", "conversation_id", "organization_id", "direction", "channel", "body", "sent_by_type")
      values (${randomUUID()}, ${legacyId}, ${orgId}, 'outgoing', 'chat', ${HOLDING_LINE_COPY}, 'ami')
    `);
    await db.insert(handoff).values({
      id: randomUUID(),
      conversationId: legacyId,
      organizationId: orgId,
      theRule: 'Ami promised a person would follow up; a person owes the reply.',
      theFacts: 'Pausing our plan for the summer',
      holdingReplyBody: HOLDING_LINE_COPY,
      holdingReplySentAt: new Date('2026-12-09T10:00:00.000Z'),
    });

    // The control: a real Ami send in the same thread, after the step back.
    const sendRows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          handoffReason: 'ami_stepped_back',
        }),
      )
      .returning();
    sendId = sendRows[0]!.id;
    await db.execute(sql`
      insert into "message" ("id", "conversation_id", "organization_id", "direction", "channel", "body", "sent_by_type")
      values (${randomUUID()}, ${sendId}, ${orgId}, 'outgoing', 'chat', 'Here is the path: Settings > Plan > Pause.', 'ami')
    `);
  });

  afterAll(async () => {
    await client.close();
    rmSync(truncatedFolder, { recursive: true, force: true });
  });

  async function holdingFlagFor(conversationId: string): Promise<boolean | null> {
    const rows = await db.select().from(message).where(eq(message.conversationId, conversationId));
    return rows[0]!.isHoldingReply;
  }

  it('flags the legacy holding line and leaves the real send alone', async () => {
    // The repo's deploy migrator (applyMigrations, by hash — see
    // migrator.ts), not drizzle's stock one: the journal's 0028 stamp is
    // older than 0027's, and the stock migrator would skip 0028 and apply
    // 0030 to a column that is not there. Production deploys run the hash
    // migrator, which applies both in journal order.
    const migrations = readMigrationFiles({ migrationsFolder: 'drizzle' });
    const applied = await applyMigrations(db, migrations);
    expect(applied).toContain(migrations.at(-1)!.hash);

    // The incident row is flagged: its words pair with the handoff note.
    expect(await holdingFlagFor(legacyId)).toBe(true);
    // The real Ami send is not: the note pairs only the holding body.
    expect(await holdingFlagFor(sendId)).toBe(false);
  });

  it('is idempotent — a rerun changes nothing', async () => {
    // The drizzle ledger already records 0030 as applied, so a rerun means
    // executing the statement again by hand — as a partial deploy's next
    // pass would. The flag predicate matches only unflagged rows.
    const file = readFileSync('drizzle/0030_backfill_holding_replies.sql', 'utf8');
    const statements = file
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    await db.execute(sql.raw(statements));
    expect(await holdingFlagFor(legacyId)).toBe(true);
    expect(await holdingFlagFor(sendId)).toBe(false);
  });

  it('reads the backfilled flag through the queue query', async () => {
    // The queue's last_outgoing_is_holding subquery is what the chip
    // derives from; the backfilled legacy row and the send row must read
    // true and false through it. The chip words and tone themselves are
    // pinned one layer up (core/conversations and features/inbox).
    const rows = await db.execute<{
      conversation_id: string;
      last_outgoing_is_holding: boolean | null;
    }>(
      sql.raw(`
      select c.id as conversation_id, (
        select m.is_holding_reply from message m
        where m.conversation_id = c.id and m.direction = 'outgoing'
        order by m.created_at desc limit 1
      ) as last_outgoing_is_holding
      from conversation c where c.id in ('${legacyId}', '${sendId}')
    `),
    );
    const byId = new Map(
      rows.rows.map((row) => [row.conversation_id, row.last_outgoing_is_holding]),
    );
    expect(byId.get(legacyId)).toBe(true);
    expect(byId.get(sendId)).toBe(false);
  });
});
