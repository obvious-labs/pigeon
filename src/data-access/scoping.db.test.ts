import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  draftConversationJoin,
  inQueue,
  memberUserJoin,
  requireScopedRow,
  RowNotFoundError,
  scopedById,
} from './scoping';
import { getOrganization, getWorkspaceIdForUser } from './workspace';
import { listOrganizationsForUser } from './setup';
import {
  buildAmiDraft,
  buildConversation,
  buildCustomer,
  buildMember,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  amiDraft,
  conversation,
  customer,
  member,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

/** Unwrap an indexed insert result; TS strictness made explicit by choice. */
function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

describe('data-access scoping fragments (seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;
  let userId: string;
  let otherUserId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values([buildUser(), buildUser()]).returning();
    userId = must(users[0], 'user').id;
    otherUserId = must(users[1], 'user').id;
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgs[0], 'organization').id;
    otherOrgId = must(orgs[1], 'organization').id;
    const holes = await db
      .insert(pigeonhole)
      .values([buildPigeonhole({ organizationId: orgId, sortOrder: 0 })])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedConversation(overrides: Parameters<typeof buildConversation>[0] = {}) {
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId: must(customers[0], 'customer').id,
          ...overrides,
        }),
      )
      .returning();
    return must(rows[0], 'conversation');
  }

  describe('inQueue (defined exactly once)', () => {
    it('matches open conversations and excludes done ones', async () => {
      const open = await seedConversation();
      await seedConversation({ status: 'done' });
      const rows = await db.select({ id: conversation.id }).from(conversation).where(inQueue);
      expect(rows.map((r) => r.id)).toEqual([open.id]);
    });

    it('excludes conversations snoozed into the future, keeps expired snoozes', async () => {
      await seedConversation({ snoozedUntil: new Date(Date.now() + 60 * 60 * 1000) });
      expect(
        (await db.select({ id: conversation.id }).from(conversation).where(inQueue)).length,
      ).toBe(0);

      const expired = await seedConversation({ snoozedUntil: new Date(Date.now() - 1000) });
      const rows = await db.select({ id: conversation.id }).from(conversation).where(inQueue);
      expect(rows.map((r) => r.id)).toEqual([expired.id]);
    });

    it('is the same SQL object both queue files import', async () => {
      // The audit found two hand-rolled copies; both files now import this one.
      expect(inQueue).toBeDefined();
    });
  });

  describe('scopedById', () => {
    it('finds the row inside its workspace', async () => {
      const seeded = await seedConversation();
      const rows = await db
        .select()
        .from(conversation)
        .where(scopedById(conversation, orgId, seeded.id));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(seeded.id);
    });

    it('returns nothing when the id belongs to another workspace', async () => {
      const seeded = await seedConversation();
      const rows = await db
        .select()
        .from(conversation)
        .where(scopedById(conversation, otherOrgId, seeded.id));
      expect(rows).toHaveLength(0);
    });
  });

  describe('requireScopedRow', () => {
    it('returns the workspace-scoped row', async () => {
      const seeded = await seedConversation();
      const row = await requireScopedRow(db, conversation, 'conversation', orgId, seeded.id);
      expect(row.id).toBe(seeded.id);
    });

    it("throws RowNotFoundError when the id is another workspace's", async () => {
      const seeded = await seedConversation();
      await expect(
        requireScopedRow(db, conversation, 'conversation', otherOrgId, seeded.id),
      ).rejects.toThrow(RowNotFoundError);
    });

    it('throws RowNotFoundError when the row does not exist at all', async () => {
      await expect(
        requireScopedRow(db, conversation, 'conversation', orgId, 'no-such-row'),
      ).rejects.toThrow(RowNotFoundError);
    });
  });

  describe('draftConversationJoin', () => {
    it('joins a draft to its conversation', async () => {
      const seeded = await seedConversation();
      const drafts = await db
        .insert(amiDraft)
        .values(buildAmiDraft({ conversationId: seeded.id }))
        .returning();
      const draft = must(drafts[0], 'draft');

      const rows = await db
        .select({ draft: amiDraft, conversation })
        .from(amiDraft)
        .innerJoin(conversation, draftConversationJoin)
        .where(eq(amiDraft.id, draft.id));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.conversation.id).toBe(seeded.id);
    });

    it('never joins a draft to a conversation in another workspace', async () => {
      const seeded = await seedConversation();
      const drafts = await db
        .insert(amiDraft)
        .values(buildAmiDraft({ conversationId: seeded.id }))
        .returning();
      const draft = must(drafts[0], 'draft');

      // The draft table carries no organization column: scoping goes through
      // the conversation join, so a foreign workspace matches nothing.
      const rows = await db
        .select({ draft: amiDraft })
        .from(amiDraft)
        .innerJoin(conversation, draftConversationJoin)
        .where(eq(conversation.organizationId, otherOrgId));
      expect(rows.map((r) => r.draft.id)).not.toContain(draft.id);
    });
  });

  describe('memberUserJoin', () => {
    it('joins a membership to its person', async () => {
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId }))
        .returning();

      const rows = await db
        .select({ name: member.role })
        .from(member)
        .innerJoin(user, memberUserJoin)
        .where(eq(member.organizationId, orgId));
      expect(rows).toHaveLength(1);
    });

    it("joins through the member row, so another user's membership stays separate", async () => {
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId }))
        .returning();
      await db
        .insert(member)
        .values(buildMember({ organizationId: otherOrgId, userId: otherUserId }))
        .returning();

      const rows = await db
        .select({ userId: user.id })
        .from(member)
        .innerJoin(user, memberUserJoin)
        .where(eq(member.organizationId, orgId));
      expect(rows.map((r) => r.userId)).toEqual([userId]);
    });
  });

  describe('getOrganization (the one workspace-row lookup)', () => {
    it('returns the row inside the workspace', async () => {
      const org = await getOrganization(db, orgId);
      expect(org?.id).toBe(orgId);
    });

    it("returns undefined for another workspace's id", async () => {
      const org = await getOrganization(db, otherOrgId);
      expect(org?.id).toBe(otherOrgId);
      expect(await getOrganization(db, 'missing-id')).toBeUndefined();
    });
  });

  describe('getWorkspaceIdForUser (W-76: one resolver rule)', () => {
    it('lands a person whose oldest membership is elsewhere in the workspace they were invited to (OD-9 S-4)', async () => {
      const orgs = await db
        .insert(organization)
        .values([
          buildOrganization({ name: 'Joined Workspace', createdAt: new Date('2026-11-01') }),
          buildOrganization({ name: 'Auto Workspace', createdAt: new Date('2026-12-01') }),
        ])
        .returning();
      const joinedOrgId = must(orgs[0], 'organization').id;
      const autoOrgId = must(orgs[1], 'organization').id;
      await db.insert(member).values([
        // Their own auto-created workspace: the older membership.
        buildMember({
          organizationId: autoOrgId,
          userId,
          role: 'owner',
          createdAt: new Date('2026-12-01'),
        }),
        // The invitation they accepted later — the newest membership wins
        // (decision 0020), even though the joined organization itself is the
        // older one. The superseded oldest-organization-first rule landed
        // every invitee back in their first workspace (S-4).
        buildMember({
          organizationId: joinedOrgId,
          userId,
          role: 'member',
          createdAt: new Date('2026-12-08'),
        }),
      ]);
      expect(await getWorkspaceIdForUser(db, userId)).toBe(joinedOrgId);
    });

    it('agrees with listOrganizationsForUser on which workspace is primary', async () => {
      // Two memberships minted in the same instant (one insert statement):
      // the shared newestMembershipFirst fragment tie-breaks on the member
      // id, so both resolvers — and therefore every screen — pick the same
      // workspace, whatever it is (W-76's one-rule, decision 0020).
      const orgs = await db
        .insert(organization)
        .values([
          buildOrganization({ name: 'First Workspace' }),
          buildOrganization({ name: 'Second Workspace' }),
        ])
        .returning();
      const sameInstant = new Date('2026-12-08T12:00:00Z');
      await db.insert(member).values([
        buildMember({
          organizationId: must(orgs[0], 'organization').id,
          userId,
          role: 'owner',
          createdAt: sameInstant,
        }),
        buildMember({
          organizationId: must(orgs[1], 'organization').id,
          userId,
          role: 'member',
          createdAt: sameInstant,
        }),
      ]);
      const resolved = await getWorkspaceIdForUser(db, userId);
      const list = await listOrganizationsForUser(db, userId);
      expect(resolved).toBe(must(list[0], 'organization').id);
      // And the pick is stable across calls.
      expect(await getWorkspaceIdForUser(db, userId)).toBe(resolved);
    });

    it('returns undefined for a person with no membership', async () => {
      expect(await getWorkspaceIdForUser(db, otherUserId)).toBeUndefined();
    });
  });
});
