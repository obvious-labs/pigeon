/**
 * The Ami settings domain actions against migrated PGlite (decision 0010):
 * autonomy changes, pigeonhole create/edit, and the workspace rename
 * (W-41..W-49). Uses the F2 factories — never the seed (W-12 to W-14).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  GoesToNotMemberError,
  PigeonholeNameTakenError,
  ReservedAutonomyError,
  RuleEmptyError,
  RuleNotOneSentenceError,
  RuleTooLongError,
  WorkspaceNameEmptyError,
  addPigeonhole,
  addHouseRule,
  editPigeonhole,
  removeHouseRule,
  renameWorkspace,
  setAmiReadingMode,
  setPigeonholeAutonomy,
} from './settings';
import {
  activityLog,
  houseRule,
  member,
  organization,
  pigeonhole,
  securityEvent,
  user,
} from '@/db/schema';
import { buildMember, buildOrganization, buildPigeonhole, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('Ami settings domain actions (PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let userId: string;
  let holeId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    orgId = must(org, 'organization').id;

    const [wren] = await db.insert(user).values(buildUser()).returning();
    userId = must(wren, 'user').id;

    // A-18's validation reads members; the harness's user is one of them.
    await db
      .insert(member)
      .values(buildMember({ organizationId: orgId, userId: userId }))
      .returning();

    const [hole] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Billing',
          nameKey: 'billing',
          description: 'Money questions',
          autonomy: 'draft_only',
          sortOrder: 0,
        }),
      )
      .returning();
    holeId = must(hole, 'pigeonhole').id;
  });

  afterAll(async () => {
    await client.close();
  });

  async function activityRows() {
    return db.select().from(activityLog).where(eq(activityLog.organizationId, orgId));
  }

  it('setPigeonholeAutonomy updates the level and logs it (W-45)', async () => {
    await setPigeonholeAutonomy(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      pigeonholeName: 'Billing',
      level: 'send',
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    expect(must(row, 'pigeonhole').autonomy).toBe('send');

    const log = await activityRows();
    expect(log).toHaveLength(1);
    expect(log[0]?.detail).toBe('Autonomy for Billing set to Send.');
    expect(log[0]?.conversationId).toBeNull();
    expect(log[0]?.actorUserId).toBe(userId);
  });

  it('setPigeonholeAutonomy refuses an unknown level', async () => {
    await expect(
      setPigeonholeAutonomy(db, {
        organizationId: orgId,
        pigeonholeId: holeId,
        pigeonholeName: 'Billing',
        level: 'yolo',
        userId,
      }),
    ).rejects.toThrow(/Unknown autonomy level/);
  });

  it('setPigeonholeAutonomy refuses a reserved hole in the chip’s own words (A-11, W-48)', async () => {
    // Shooed and Needs a human are never drafted or sent to; a real level
    // (Send) must be refused, not written — the audit finding.
    const [shooed] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Shooed',
          nameKey: 'shooed',
          autonomy: 'no_reply',
          sortOrder: 1,
        }),
      )
      .returning();
    const shooedId = must(shooed, 'shooed hole').id;

    await expect(
      setPigeonholeAutonomy(db, {
        organizationId: orgId,
        pigeonholeId: shooedId,
        pigeonholeName: 'Shooed',
        level: 'send',
        userId,
      }),
    ).rejects.toBeInstanceOf(ReservedAutonomyError);
    await expect(
      setPigeonholeAutonomy(db, {
        organizationId: orgId,
        pigeonholeId: shooedId,
        pigeonholeName: 'Shooed',
        level: 'send',
        userId,
      }),
    ).rejects.toThrow(/^Shooed is No reply\. Ami never drafts or sends there/);
    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, shooedId));
    expect(must(row, 'shooed hole').autonomy).toBe('no_reply');
    expect(await activityRows()).toHaveLength(0);
  });

  it('setPigeonholeAutonomy refuses a reserved hole with a LEGACY stored level (#247)', async () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the stored-level read let the
    // write through. The slug — not the stored level — must refuse.
    const [legacy] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
          sortOrder: 1,
        }),
      )
      .returning();
    const legacyId = must(legacy, 'legacy reserved hole').id;

    await expect(
      setPigeonholeAutonomy(db, {
        organizationId: orgId,
        pigeonholeId: legacyId,
        pigeonholeName: 'Needs a human',
        level: 'send',
        userId,
      }),
    ).rejects.toThrow(/^Needs a human is Never Ami\. Ami never drafts or sends there/);
    // The stored level is untouched, still awaiting the backfill migration.
    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, legacyId));
    expect(must(row, 'legacy reserved hole').autonomy).toBe('draft_only');
    expect(await activityRows()).toHaveLength(0);
  });

  it('setPigeonholeAutonomy refuses a stale pigeonhole id', async () => {
    await expect(
      setPigeonholeAutonomy(db, {
        organizationId: orgId,
        pigeonholeId: 'ph-gone',
        pigeonholeName: 'Ghost',
        level: 'send',
        userId,
      }),
    ).rejects.toThrow(/Unknown pigeonhole/);
  });

  it('addPigeonhole creates the hole last, at Draft only, and logs it (W-47)', async () => {
    const created = await addPigeonhole(db, {
      organizationId: orgId,
      name: 'Partnerships',
      description: 'Deals and partners',
      goesTo: userId,
      userId,
    });

    expect(created.name).toBe('Partnerships');

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, created.id));
    const hole = must(row, 'created pigeonhole');
    expect(hole.autonomy).toBe('draft_only');
    expect(hole.ownerId).toBe(userId);
    expect(hole.goesTo).toBeNull();

    const log = await activityRows();
    expect(log[0]?.detail).toBe('Pigeonhole Partnerships added. It starts at Draft only.');
  });

  it('addPigeonhole honors the level the Autonomy picker chose (W-47, Dec 10 decision)', async () => {
    const created = await addPigeonhole(db, {
      organizationId: orgId,
      name: 'Escalations',
      description: 'Upset visitors',
      goesTo: userId,
      autonomy: 'ask_first',
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, created.id));
    const hole = must(row, 'created pigeonhole');
    expect(hole.autonomy).toBe('ask_first');

    const log = await activityRows();
    expect(log[0]?.detail).toBe('Pigeonhole Escalations added. It starts at Ask first.');
  });

  it('addPigeonhole refuses a name that differs only in case or spacing (W-47)', async () => {
    await expect(
      addPigeonhole(db, {
        organizationId: orgId,
        name: '  BILLING  ',
        description: '',
        goesTo: null,
        userId,
      }),
    ).rejects.toBeInstanceOf(PigeonholeNameTakenError);
  });

  it('editPigeonhole renames, moves the destination, and logs the sort change (W-45, W-46)', async () => {
    await editPigeonhole(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      name: 'Money',
      description: 'Refunds and invoices',
      goesTo: 'ami',
      autonomy: 'ask_first',
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    const hole = must(row, 'edited pigeonhole');
    expect(hole.name).toBe('Money');
    // A-2: the key is immutable after create — a rename never rewrites the
    // string the Ami pipeline and the /inbox/<nameKey> queue URLs look up.
    expect(hole.nameKey).toBe('billing');
    expect(hole.description).toBe('Refunds and invoices');
    expect(hole.goesTo).toBe('ami');
    expect(hole.ownerId).toBeNull();
    expect(hole.autonomy).toBe('ask_first');

    const log = await activityRows();
    // CK-4: the line names every change the edit made — description,
    // autonomy, and the rename — in one entry.
    expect(log[0]?.detail).toBe(
      'Pigeonhole Money edited. Ami sorts new messages by the new description. Autonomy for Money set to Ask first. Pigeonhole Billing renamed to Money.',
    );
  });

  it('editPigeonhole keeps a reserved autonomy untouched (W-48 Shooed)', async () => {
    await db.update(pigeonhole).set({ autonomy: 'never' }).where(eq(pigeonhole.id, holeId));

    await editPigeonhole(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      name: 'Billing',
      description: 'Money questions',
      goesTo: null,
      autonomy: 'never',
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    expect(must(row, 'shooed hole').autonomy).toBe('never');
  });

  it('editPigeonhole saves a reserved hole with autonomy omitted and touches nothing autonomy-related (Dec 10 production 500)', async () => {
    // The production log's 500: the settings action reached the autonomy
    // write unconditionally for a Never-Ami hole, the guard threw, and the
    // person got a raw failure. autonomy: null is the reserved dialog's
    // save — it must succeed and leave the chip value exactly as stored.
    await db.update(pigeonhole).set({ autonomy: 'never' }).where(eq(pigeonhole.id, holeId));

    await editPigeonhole(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      name: 'Needs a human',
      description: 'Contracts, legal questions, or anyone upset twice.',
      goesTo: null,
      autonomy: null,
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    expect(must(row, 'reserved hole').autonomy).toBe('never');
  });

  it('editPigeonhole refuses to give a reserved hole a real level (A-11)', async () => {
    // A genuine reserved hole by slug (W-8): the audit finding was that a
    // forged or stale request could hand Send to a hole Ami must never
    // reply from. The edit dialog never offers it.
    const [shooed] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Shooed',
          nameKey: 'shooed',
          autonomy: 'no_reply',
          sortOrder: 1,
        }),
      )
      .returning();
    const shooedId = must(shooed, 'shooed hole').id;

    await expect(
      editPigeonhole(db, {
        organizationId: orgId,
        pigeonholeId: shooedId,
        name: 'Shooed',
        description: 'Spam and cold sales pitches. Nobody is notified.',
        goesTo: null,
        autonomy: 'send',
        userId,
      }),
    ).rejects.toBeInstanceOf(ReservedAutonomyError);
    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, shooedId));
    expect(must(row, 'shooed hole').autonomy).toBe('no_reply');
  });

  it('editPigeonhole refuses a real level on a reserved hole with a LEGACY stored level (#247)', async () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed. The slug — not the stored level —
    // must refuse the write.
    const [legacy] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
          sortOrder: 1,
        }),
      )
      .returning();
    const legacyId = must(legacy, 'legacy reserved hole').id;

    await expect(
      editPigeonhole(db, {
        organizationId: orgId,
        pigeonholeId: legacyId,
        name: 'Needs a human',
        description: 'Contracts, legal questions, or anyone upset twice.',
        goesTo: null,
        autonomy: 'send',
        userId,
      }),
    ).rejects.toThrow(/^Needs a human is Never Ami\. Ami never drafts or sends there/);
    // The stored level is untouched, still awaiting the backfill migration.
    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, legacyId));
    expect(must(row, 'legacy reserved hole').autonomy).toBe('draft_only');
  });

  it('editPigeonhole never rewrites the nameKey, even on a rename (A-2)', async () => {
    // Renaming alone must not move the queue URL: /inbox/billing must keep
    // resolving after the row's name changes.
    await editPigeonhole(db, {
      organizationId: orgId,
      pigeonholeId: holeId,
      name: 'Money things',
      description: 'Money questions',
      goesTo: null,
      autonomy: 'ask_first',
      userId,
    });

    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    expect(must(row, 'hole').name).toBe('Money things');
    expect(must(row, 'hole').nameKey).toBe('billing');
  });

  it('editPigeonhole refuses a destination outside the workspace (A-18)', async () => {
    // A member of another workspace, or a bare id, is refused — not stored.
    const [outsider] = await db.insert(user).values(buildUser()).returning();
    const outsiderId = must(outsider, 'outsider user').id;

    await expect(
      editPigeonhole(db, {
        organizationId: orgId,
        pigeonholeId: holeId,
        name: 'Billing',
        description: 'Money questions',
        goesTo: outsiderId,
        autonomy: 'ask_first',
        userId,
      }),
    ).rejects.toBeInstanceOf(GoesToNotMemberError);
    const [row] = await db.select().from(pigeonhole).where(eq(pigeonhole.id, holeId));
    expect(must(row, 'hole').ownerId).toBeNull();
  });

  it('addPigeonhole refuses a destination outside the workspace (A-18)', async () => {
    const [outsider] = await db.insert(user).values(buildUser()).returning();
    const outsiderId = must(outsider, 'outsider user').id;

    await expect(
      addPigeonhole(db, {
        organizationId: orgId,
        name: 'Partnerships',
        description: 'Deals and partners',
        goesTo: outsiderId,
        userId,
      }),
    ).rejects.toBeInstanceOf(GoesToNotMemberError);
    expect(await db.select().from(pigeonhole)).toHaveLength(1);
  });

  it('renameWorkspace renames the organization and logs it (W-49)', async () => {
    await renameWorkspace(db, {
      organizationId: orgId,
      name: 'Bird Seed HQ',
      userId,
    });

    const [row] = await db.select().from(organization).where(eq(organization.id, orgId));
    expect(must(row, 'organization').name).toBe('Bird Seed HQ');

    const log = await activityRows();
    expect(log[0]?.detail).toBe('Workspace renamed to Bird Seed HQ.');
  });

  it('renameWorkspace refuses an empty name (W-49)', async () => {
    await expect(
      renameWorkspace(db, {
        organizationId: orgId,
        name: '   ',
        userId,
      }),
    ).rejects.toBeInstanceOf(WorkspaceNameEmptyError);
  });

  it('house rules add and remove through the domain layer (W-43, W-44)', async () => {
    await addHouseRule(db, {
      organizationId: orgId,
      text: 'Never promise a refund without asking.',
      userId,
    });

    const rules = await db.select().from(houseRule);
    expect(rules).toHaveLength(1);
    expect(rules[0]?.text).toBe('Never promise a refund without asking.');

    await removeHouseRule(db, {
      organizationId: orgId,
      ruleId: must(rules[0], 'house rule').id,
      userId,
    });

    expect(await db.select().from(houseRule)).toHaveLength(0);
  });

  it('refuses a two-sentence rule with its own words (W-44)', async () => {
    // The walked build drew no refusal at all for two sentences.
    await expect(
      addHouseRule(db, {
        organizationId: orgId,
        text: 'Never offer a discount. Always be kind.',
        userId,
      }),
    ).rejects.toBeInstanceOf(RuleNotOneSentenceError);
    expect(await db.select().from(houseRule)).toHaveLength(0);

    // An abbreviation is not a second sentence; the rule lands.
    await addHouseRule(db, {
      organizationId: orgId,
      text: 'Use the U.S. spelling in every reply.',
      userId,
    });
    expect(await db.select().from(houseRule)).toHaveLength(1);
  });

  it('refuses an empty rule with its own words (W-44)', async () => {
    await expect(
      addHouseRule(db, {
        organizationId: orgId,
        text: '   ',
        userId,
      }),
    ).rejects.toBeInstanceOf(RuleEmptyError);
    await expect(
      addHouseRule(db, {
        organizationId: orgId,
        text: '',
        userId,
      }),
    ).rejects.toBeInstanceOf(RuleEmptyError);
  });

  it('still refuses an over-length rule (W-44)', async () => {
    await expect(
      addHouseRule(db, {
        organizationId: orgId,
        text: 'x'.repeat(201),
        userId,
      }),
    ).rejects.toBeInstanceOf(RuleTooLongError);
  });

  it('stores the what-Ami-reads choice and logs it (issue #333)', async () => {
    await setAmiReadingMode(db, {
      organizationId: orgId,
      userId,
      reading: 'full',
    });
    const rows = await db.select().from(organization).where(eq(organization.id, orgId));
    expect(must(rows[0], 'organization').amiReading).toBe('full');
    const logged = await db.select().from(activityLog).where(eq(activityLog.organizationId, orgId));
    expect(logged).toHaveLength(1);
    expect(logged[0]?.detail).toContain('Ami now reads messages as written');

    await setAmiReadingMode(db, {
      organizationId: orgId,
      userId,
      reading: 'redact',
    });
    const after = await db.select().from(organization).where(eq(organization.id, orgId));
    expect(must(after[0], 'organization').amiReading).toBe('redact');
    const loggedAgain = await db
      .select()
      .from(activityLog)
      .where(eq(activityLog.organizationId, orgId));
    expect(loggedAgain).toHaveLength(2);
    expect(loggedAgain[1]?.detail).toContain('Ami now reads redacted messages');
  });

  it('skips the write and both log lines when the reading choice is unchanged (#331 polish)', async () => {
    // The choice is at its default ('redact') from the factory; re-applying
    // it is a no-op: the stored value stays, and neither log gains a line.
    await setAmiReadingMode(db, {
      organizationId: orgId,
      userId,
      reading: 'redact',
    });
    const rows = await db.select().from(organization).where(eq(organization.id, orgId));
    expect(must(rows[0], 'organization').amiReading).toBe('redact');
    expect(await activityRows()).toHaveLength(0);
    const events = await db.select().from(securityEvent);
    expect(events).toHaveLength(0);

    // Same after a real change: re-applying the now-active value is again a
    // no-op on top of the one real write.
    await setAmiReadingMode(db, { organizationId: orgId, userId, reading: 'full' });
    await setAmiReadingMode(db, { organizationId: orgId, userId, reading: 'full' });
    const after = await db.select().from(organization).where(eq(organization.id, orgId));
    expect(must(after[0], 'organization').amiReading).toBe('full');
    expect(await activityRows()).toHaveLength(1);
    expect(await db.select().from(securityEvent)).toHaveLength(1);
  });

  it('refuses an unknown what-Ami-reads value instead of storing it (issue #333)', async () => {
    await expect(
      setAmiReadingMode(db, {
        organizationId: orgId,
        userId,
        reading: 'redacted' as never,
      }),
    ).rejects.toThrow(/Unknown what-Ami-reads value/);
    const rows = await db.select().from(organization).where(eq(organization.id, orgId));
    // The default survives a refused write.
    expect(must(rows[0], 'organization').amiReading).toBe('redact');
  });
});
