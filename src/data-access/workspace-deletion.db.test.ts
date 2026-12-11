/**
 * The workspace deletion's destructive paths over PGlite (issue #332):
 * the organization row goes and its foreign keys do the work. The test
 * seeds one row in each workspace-scoped family that matters to the act's
 * words (members, invitations, the sign-in policy, a connector with its
 * credentials, customers, conversations with messages, the Ami
 * configuration, the security log) and pins each family's cascade, while
 * the person's own rows survive untouched.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  connector,
  conversation,
  customer,
  houseRule,
  invitation,
  member,
  message,
  organization,
  pigeonhole,
  securityEvent,
  session,
  signInPolicy,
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
import { deleteWorkspaceRow } from './workspace-deletion';

describe('workspace deletion data access', () => {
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

  it('cascades every workspace-scoped family and leaves the person whole', async () => {
    await truncateAll(db);
    const owner = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    const personId = owner.id;

    await db
      .insert(member)
      .values([{ id: randomUUID(), organizationId: org.id, userId: personId, role: 'owner' }]);
    await db.insert(invitation).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        email: 'pending@example.com',
        role: 'member',
        status: 'pending',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        inviterId: personId,
      },
    ]);
    await db
      .insert(signInPolicy)
      .values([{ id: randomUUID(), organizationId: org.id, method: 'google' }]);
    await db.insert(connector).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        kind: 'slack',
        status: 'connected',
        accessToken: 'xoxb-encrypted-at-rest',
      },
    ]);
    const hole = (
      await db
        .insert(pigeonhole)
        .values([buildPigeonhole({ organizationId: org.id })])
        .returning()
    )[0]!;
    const customerRow = (
      await db
        .insert(customer)
        .values([buildCustomer({ organizationId: org.id, name: 'Bright Kite' })])
        .returning()
    )[0]!;
    const conversationRow = (
      await db
        .insert(conversation)
        .values([
          buildConversation({
            organizationId: org.id,
            pigeonholeId: hole.id,
            customerId: customerRow.id,
            status: 'done',
          }),
        ])
        .returning()
    )[0]!;
    await db
      .insert(message)
      .values([buildMessage({ conversationId: conversationRow.id, organizationId: org.id })]);
    await db.insert(houseRule).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        text: 'Answer billing questions from the Stripe facts.',
        createdById: personId,
      },
    ]);
    await db.insert(securityEvent).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        action: 'sign_in',
        detail: 'Signed in.',
        actorUserId: personId,
      },
    ]);
    await db.insert(session).values([
      {
        id: randomUUID(),
        token: `tok-${randomUUID()}`,
        userId: personId,
        expiresAt: new Date(Date.now() + 3_600_000),
        ipAddress: '203.0.113.4',
        userAgent: 'test',
      },
    ]);

    const deleted = await deleteWorkspaceRow(db, {
      organizationId: org.id,
      audit: {
        action: 'workspace_deleted',
        detail: 'Bird Seed was deleted.',
        actorUserId: personId,
      },
    });
    expect(deleted).toBe(true);

    // The workspace and every family that referenced it are gone.
    expect(await db.select({ id: organization.id }).from(organization)).toHaveLength(0);
    expect(await db.select({ id: member.id }).from(member)).toHaveLength(0);
    expect(await db.select({ id: invitation.id }).from(invitation)).toHaveLength(0);
    expect(await db.select({ id: signInPolicy.organizationId }).from(signInPolicy)).toHaveLength(0);
    expect(await db.select({ id: connector.id }).from(connector)).toHaveLength(0);
    expect(await db.select({ id: customer.id }).from(customer)).toHaveLength(0);
    expect(await db.select({ id: conversation.id }).from(conversation)).toHaveLength(0);
    expect(await db.select({ id: message.id }).from(message)).toHaveLength(0);
    expect(await db.select({ id: pigeonhole.id }).from(pigeonhole)).toHaveLength(0);
    expect(await db.select({ id: houseRule.id }).from(houseRule)).toHaveLength(0);
    // The workspace's own security log dies with the workspace.
    expect(await db.select({ id: securityEvent.id }).from(securityEvent)).toHaveLength(0);

    // The person and their own rows survive: the account is not deleted.
    expect(await db.select({ id: user.id }).from(user)).toHaveLength(1);
    expect(await db.select({ id: session.id }).from(session)).toHaveLength(1);
  });

  it('deletes nothing when the id is not a workspace', async () => {
    await truncateAll(db);
    const owner = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db
      .insert(member)
      .values([{ id: randomUUID(), organizationId: org.id, userId: owner.id, role: 'owner' }]);
    const deleted = await deleteWorkspaceRow(db, {
      organizationId: 'org-not-here',
      audit: {
        action: 'workspace_deleted',
        detail: 'Nothing was deleted.',
        actorUserId: owner.id,
      },
    });
    expect(deleted).toBe(false);
    expect(await db.select({ id: organization.id }).from(organization)).toHaveLength(1);
  });
});
