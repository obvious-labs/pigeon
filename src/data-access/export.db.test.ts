/**
 * The workspace export's db read over PGlite (issue #332): the file gathers
 * every conversation with its messages in order, the people with their
 * roles, and the settings; a second workspace's rows stay out.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  conversation,
  customer,
  houseRule,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { buildWorkspaceExport } from './export';

describe('workspace export data access', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  async function seed(): Promise<{ orgId: string; otherOrgId: string }> {
    await truncateAll(db);
    const orgs = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    const org = orgs[0]!;
    const otherOrg = orgs[1]!;
    const people = await db.insert(user).values([buildUser(), buildUser()]).returning();
    const owner = people[0]!;
    const teammate = people[1]!;
    await db.insert(member).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        userId: owner.id,
        role: 'owner',
        jobTitle: 'Founder',
      },
      {
        id: randomUUID(),
        organizationId: org.id,
        userId: teammate.id,
        role: 'member',
      },
    ]);
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: org.id,
          name: 'How-to',
          nameKey: 'how-to',
          sortOrder: 1,
        }),
        buildPigeonhole({
          organizationId: org.id,
          name: 'Feature request',
          nameKey: 'feature-request',
          sortOrder: 2,
        }),
      ])
      .returning();
    await db
      .insert(houseRule)
      .values([{ id: randomUUID(), organizationId: org.id, text: 'Never promise a date.' }]);
    const nell = (
      await db
        .insert(customer)
        .values([buildCustomer({ organizationId: org.id, name: 'Nell Abara', company: 'Acme' })])
        .returning()
    )[0]!;
    const convs = await db
      .insert(conversation)
      .values([
        buildConversation({
          organizationId: org.id,
          pigeonholeId: holes[0]!.id,
          customerId: nell.id,
          subject: 'Import stuck',
        }),
        buildConversation({
          organizationId: org.id,
          pigeonholeId: holes[1]!.id,
          customerId: nell.id,
          subject: 'Dark mode',
        }),
      ])
      .returning();
    await db.insert(message).values([
      buildMessage({
        conversationId: convs[0]!.id,
        organizationId: org.id,
        direction: 'incoming',
        body: 'Import is stuck at 40%.',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      }),
      buildMessage({
        conversationId: convs[0]!.id,
        organizationId: org.id,
        direction: 'outgoing',
        body: 'On it now.',
        createdAt: new Date('2026-12-01T10:05:00Z'),
      }),
      buildMessage({
        conversationId: convs[1]!.id,
        organizationId: org.id,
        direction: 'incoming',
        body: 'Can I get dark mode?',
        createdAt: new Date('2026-12-02T09:00:00Z'),
      }),
    ]);
    return { orgId: org.id, otherOrgId: otherOrg.id };
  }

  it('gathers the conversations with their messages, the people and the settings', async () => {
    const { orgId } = await seed();
    const data = await buildWorkspaceExport(db, orgId);

    expect(data.workspace.name).toBeTruthy();
    expect(data.workspace.pigeonholes.map((hole) => hole.name)).toEqual([
      'How-to',
      'Feature request',
    ]);
    expect(data.workspace.houseRules).toEqual([
      { text: 'Never promise a date.', createdAt: expect.any(String) },
    ]);
    expect(data.people).toHaveLength(2);
    expect(data.people[0]).toMatchObject({ role: 'owner', jobTitle: 'Founder' });
    expect(data.people[1]).toMatchObject({ role: 'member' });

    expect(data.conversations).toHaveLength(2);
    const importStuck = data.conversations.find((c) => c.subject === 'Import stuck')!;
    expect(importStuck.pigeonhole).toBe('How-to');
    expect(importStuck.customer).toMatchObject({ name: 'Nell Abara', company: 'Acme' });
    expect(importStuck.messages.map((m) => m.body)).toEqual([
      'Import is stuck at 40%.',
      'On it now.',
    ]);
    const darkMode = data.conversations.find((c) => c.subject === 'Dark mode')!;
    expect(darkMode.messages).toHaveLength(1);
    expect(data.exportedAt).toBeTruthy();
  });

  it('keeps the other workspace out of the file', async () => {
    const { orgId, otherOrgId } = await seed();
    const otherUser = (await db.insert(user).values([buildUser()]).returning())[0]!;
    await db
      .insert(member)
      .values([
        { id: randomUUID(), organizationId: otherOrgId, userId: otherUser.id, role: 'owner' },
      ]);
    const otherCustomer = (
      await db
        .insert(customer)
        .values([buildCustomer({ organizationId: otherOrgId })])
        .returning()
    )[0]!;
    const otherHole = (
      await db
        .insert(pigeonhole)
        .values([buildPigeonhole({ organizationId: otherOrgId, name: 'Other hole' })])
        .returning()
    )[0]!;
    const otherConv = (
      await db
        .insert(conversation)
        .values([
          buildConversation({
            organizationId: otherOrgId,
            pigeonholeId: otherHole.id,
            customerId: otherCustomer.id,
            subject: 'Not yours',
          }),
        ])
        .returning()
    )[0]!;
    await db.insert(message).values([
      buildMessage({
        conversationId: otherConv.id,
        organizationId: otherOrgId,
        direction: 'incoming',
        body: 'other workspace',
      }),
    ]);

    const data = await buildWorkspaceExport(db, orgId);
    expect(data.people.some((p) => p.email === otherUser.email)).toBe(false);
    expect(data.conversations.some((c) => c.subject === 'Not yours')).toBe(false);
    expect(data.workspace.pigeonholes.some((hole) => hole.name === 'Other hole')).toBe(false);
  });

  it('serializes to JSON with every date an ISO string', async () => {
    const { orgId } = await seed();
    const data = await buildWorkspaceExport(db, orgId);
    const json = JSON.stringify(data);
    expect(json).toContain('Import stuck');
    const reparsed = JSON.parse(json) as { conversations: { createdAt: string }[] };
    expect(reparsed.conversations[0]!.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
