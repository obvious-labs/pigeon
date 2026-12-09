/**
 * Pins the Ami data layer against migrated PGlite (CK-3, CK-4, production
 * walk 2026-12-09): one activity entry renders as one row however many
 * drafts the conversation holds, real handoffs write their handoff note,
 * and the Partnerships suggestion counts only rows that back it. Uses the
 * F2 factories — never the seed (W-12 to W-14).
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { countPartnershipPitchesInHowTo, listWorkspaceActivity } from './ami';
import { recordActivity, upsertHandoffNote } from './inbox';
import { getHandoffForConversation } from './conversations';
import {
  buildAmiDraft,
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import {
  amiDraft,
  conversation,
  customer,
  handoff,
  message,
  organization,
  pigeonhole,
} from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('the Ami data layer (PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let conversationId: string;

  beforeEach(async () => {
    const setup = await testDb();
    db = setup.db;
    client = setup.client;

    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    orgId = must(org, 'organization').id;

    const [hole] = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          name: 'Billing',
          nameKey: 'billing',
          sortOrder: 0,
        }),
      )
      .returning();
    holeId = must(hole, 'pigeonhole').id;

    const [cust] = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();

    const [cnv] = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          customerId: must(cust, 'customer').id,
          pigeonholeId: holeId,
          subject: 'Invite a teammate',
        }),
      )
      .returning();
    conversationId = must(cnv, 'conversation').id;
  });

  afterAll(async () => {
    await client?.end?.();
  });

  describe('listWorkspaceActivity (CK-4)', () => {
    it('one activity entry is one row even when the conversation holds two drafts', async () => {
      await recordActivity(db, {
        organizationId: orgId,
        conversationId,
        action: 'done',
        actorType: 'user',
        detail: 'marked done',
      });
      // Two non-sent drafts on the same conversation — the shape the undo
      // window and re-drafts leave behind.
      await db.insert(amiDraft).values([
        buildAmiDraft({
          conversationId,
          organizationId: orgId,
          status: 'set_aside',
          createdAt: new Date('2026-12-08T10:00:00Z'),
        }),
        buildAmiDraft({
          conversationId,
          organizationId: orgId,
          status: 'draft',
          createdAt: new Date('2026-12-08T10:01:00Z'),
        }),
      ]);

      const rows = await listWorkspaceActivity(db, orgId);
      const doneRows = rows.filter((row) => row.entry.action === 'done');
      expect(doneRows).toHaveLength(1);
      expect(doneRows[0]?.entry.detail).toBe('marked done');
    });
  });

  describe('upsertHandoffNote (CK-4)', () => {
    it('writes one note per conversation and revises it in place', async () => {
      await upsertHandoffNote(db, {
        organizationId: orgId,
        conversationId,
        theRule: 'Prices go to a person.',
        theFacts: 'They asked about the contract.',
      });
      await upsertHandoffNote(db, {
        organizationId: orgId,
        conversationId,
        theRule: 'Ami promised a person would follow up.',
        theFacts: 'They asked about the contract.',
        holdingReplySentAt: new Date(),
        holdingReplyBody: 'A person will answer within one business day.',
      });

      const rows = await db.select().from(handoff).where(eq(handoff.organizationId, orgId));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.theRule).toBe('Ami promised a person would follow up.');
      expect(rows[0]?.holdingReplyBody).toContain('within one business day');
      expect(
        must(await getHandoffForConversation(db, orgId, conversationId), 'note').conversationId,
      ).toBe(conversationId);
    });
  });

  describe('countPartnershipPitchesInHowTo (CK-3)', () => {
    it('counts distinct pitch conversations filed under How-to, this month only', async () => {
      const [howTo] = await db
        .insert(pigeonhole)
        .values(
          buildPigeonhole({
            organizationId: orgId,
            name: 'How-to',
            nameKey: 'how-to',
            sortOrder: 1,
          }),
        )
        .returning();
      const howToId = must(howTo, 'how-to hole').id;

      const [pitchCnv] = await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: orgId,
            customerId: (
              await db.select().from(customer).where(eq(customer.organizationId, orgId))
            )[0]!.id,
            pigeonholeId: howToId,
            subject: 'Working together',
          }),
        )
        .returning();
      const [supportCnv] = await db
        .insert(conversation)
        .values(
          buildConversation({
            organizationId: orgId,
            customerId: (
              await db.select().from(customer).where(eq(customer.organizationId, orgId))
            )[0]!.id,
            pigeonholeId: howToId,
            subject: 'Export is broken',
          }),
        )
        .returning();

      await db.insert(message).values([
        buildMessage({
          organizationId: orgId,
          conversationId: must(pitchCnv, 'pitch conversation').id,
          body: 'We would love to explore a partnership with your team.',
        }),
        buildMessage({
          organizationId: orgId,
          conversationId: must(supportCnv, 'support conversation').id,
          body: 'The export button does nothing in Safari.',
        }),
      ]);

      const monthStart = new Date(Date.UTC(2026, 11, 1));
      expect(await countPartnershipPitchesInHowTo(db, orgId, monthStart)).toBe(1);
    });

    it('counts zero when the workspace has no How-to hole', async () => {
      expect(await countPartnershipPitchesInHowTo(db, orgId, new Date(Date.UTC(2026, 11, 1)))).toBe(
        0,
      );
    });
  });
});
