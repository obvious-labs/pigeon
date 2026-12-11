/**
 * The account deletion core's paths (issue #332): the gate's words, the
 * typed-name match, and the service's refusals over PGlite. The
 * transaction's cascade behavior is pinned in the db test.
 */
// @vitest-environment happy-dom
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DELETE_ACCOUNT_CONFIRM,
  DELETE_ACCOUNT_EMAIL_MISMATCH,
  DELETE_ACCOUNT_MISMATCH,
  deleteAccount,
  deleteAccountFieldLabel,
  deleteAccountTitle,
  deleteAccountWords,
  deleteAccountWordsWorkspaceless,
  deleteAccountWithoutWorkspace,
  refusalWorkspaceId,
  soleOwnerRefusal,
  workspaceNameMatches,
} from './deletion';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { member, organization, user } from '@/db/schema';

describe('the account deletion words', () => {
  it('say what goes, what stays, and that there is no way back', () => {
    const words = deleteAccountWords('Bird Seed', 1);
    expect(words).toContain('You are leaving Bird Seed.');
    expect(words).toContain('Your sign-in, your sessions and your membership go with it.');
    expect(words).toContain('The conversations themselves stay with the workspace.');
    expect(words).toContain('There is no way back.');
    const multi = deleteAccountWords('Bird Seed', 3);
    expect(multi).toContain('(3 in all)');
  });

  it('ask for the workspace name and refuse a mismatch plainly', () => {
    expect(deleteAccountTitle()).toBe('Delete your account?');
    expect(deleteAccountFieldLabel('Bird Seed')).toBe('Type "Bird Seed" to confirm');
    expect(DELETE_ACCOUNT_CONFIRM).toBe('Delete my account');
    expect(DELETE_ACCOUNT_MISMATCH).toContain('Nothing was deleted');
  });

  it('tell a sole owner the one way out', () => {
    expect(soleOwnerRefusal('Bird Seed')).toContain('only owner of Bird Seed');
    // The true remedy (the re-walk's F-A): ownership moves on the Team
    // screen, by invite-time role or an existing member's promotion.
    expect(soleOwnerRefusal('Bird Seed')).toContain('Invite a teammate with the owner role');
    expect(soleOwnerRefusal('Bird Seed')).toContain(
      'make an existing member an owner from the Team screen',
    );
    expect(soleOwnerRefusal('Bird Seed')).not.toContain('Settings');
  });

  it('name the blocking workspace in the refusal, not the signed-into one (F-D)', () => {
    expect(refusalWorkspaceId('other-org', 'current-org')).toBe('other-org');
    expect(refusalWorkspaceId(undefined, 'current-org')).toBe('current-org');
  });

  it('match the typed name exactly, forgiving only a trim', () => {
    expect(workspaceNameMatches('Bird Seed', 'Bird Seed')).toBe(true);
    expect(workspaceNameMatches(' Bird Seed ', 'Bird Seed')).toBe(true);
    expect(workspaceNameMatches('bird seed', 'Bird Seed')).toBe(false);
    expect(workspaceNameMatches('Bird Seed!', 'Bird Seed')).toBe(false);
  });
});

describe('the workspaceless deletion words (F-G)', () => {
  it('name only what a person without a workspace loses', () => {
    const words = deleteAccountWordsWorkspaceless();
    expect(words).toContain('You hold no workspace');
    expect(words).toContain('erases only your sign-in and your sessions');
    expect(words).toContain('There is no way back.');
    // No membership can leave, so the workspaceful words would lie.
    expect(words).not.toContain('membership');
  });

  it('ask for the email as the typed confirmation and refuse a mismatch plainly', () => {
    // The same field template as the workspaceful dialog: what varies is
    // the token, the person's email instead of a workspace's name.
    expect(deleteAccountFieldLabel('shells@birdseed.example')).toBe(
      'Type "shells@birdseed.example" to confirm',
    );
    expect(DELETE_ACCOUNT_EMAIL_MISMATCH).toContain('The address does not match');
    expect(DELETE_ACCOUNT_EMAIL_MISMATCH).toContain('Nothing was deleted');
  });
});

describe('the account deletion service', () => {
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

  async function seedWorkspace(
    options: {
      soleOwner?: boolean;
      personRole?: 'owner' | 'member';
    } = {},
  ): Promise<{
    userId: string;
    organizationId: string;
    coOwnerId?: string;
  }> {
    await truncateAll(db);
    const person = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db.insert(member).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        userId: person.id,
        role: options.personRole ?? 'owner',
      },
    ]);
    let coOwnerId: string | undefined;
    if (!options.soleOwner) {
      const coOwner = (await db.insert(user).values([buildUser()]).returning())[0]!;
      await db.insert(member).values([
        {
          id: randomUUID(),
          organizationId: org.id,
          userId: coOwner.id,
          role: 'owner',
        },
      ]);
      coOwnerId = coOwner.id;
    }
    return { userId: person.id, organizationId: org.id, coOwnerId };
  }

  it('deletes the account when a co-owner holds the owner role', async () => {
    const { userId, organizationId } = await seedWorkspace();
    const result = await deleteAccount(db, {
      userId,
      organizationId,
      typedName: 'Bird Seed',
    });
    expect(result).toEqual({ ok: true });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(1); // the co-owner's row remains
    expect(rows[0]!.id).not.toBe(userId);
  });

  it('refuses the sole owner without deleting anything', async () => {
    const { userId, organizationId } = await seedWorkspace({ soleOwner: true });
    const result = await deleteAccount(db, {
      userId,
      organizationId,
      typedName: 'Bird Seed',
    });
    expect(result).toMatchObject({ ok: false, code: 'sole_owner', workspaceName: 'Bird Seed' });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(userId);
  });

  it('refuses a mismatched name without deleting anything', async () => {
    const { userId, organizationId } = await seedWorkspace();
    const result = await deleteAccount(db, {
      userId,
      organizationId,
      typedName: 'Bird Seed!',
    });
    expect(result).toEqual({ ok: false, code: 'name_mismatch' });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(2);
  });
});

describe('the workspaceless deletion service (F-G)', () => {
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

  /** A person who holds no membership anywhere: the /start screen's person. */
  async function seedWorkspaceless(email?: string): Promise<string> {
    await truncateAll(db);
    const person = (
      await db
        .insert(user)
        .values([buildUser({ email: email ?? 'shells@birdseed.example' })])
        .returning()
    )[0]!;
    return person.id;
  }

  it('deletes a workspaceless account outright when the typed email matches', async () => {
    const userId = await seedWorkspaceless();

    const result = await deleteAccountWithoutWorkspace(db, {
      userId,
      typedEmail: ' shells@birdseed.example ',
    });

    expect(result).toEqual({ ok: true });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(0);
  });

  it('refuses a mismatched email without deleting anything', async () => {
    const userId = await seedWorkspaceless();

    const result = await deleteAccountWithoutWorkspace(db, {
      userId,
      typedEmail: 'other@birdseed.example',
    });

    expect(result).toEqual({ ok: false, code: 'email_mismatch' });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(userId);
  });

  it('still refuses a sole owner, so a stale screen cannot act behind the gate', async () => {
    // The gate is defensive: a workspaceless person holds no ownership.
    // It exists for the stale screen whose person created a workspace
    // after the page rendered.
    await truncateAll(db);
    const person = (
      await db
        .insert(user)
        .values([buildUser({ email: 'shells@birdseed.example' })])
        .returning()
    )[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db.insert(member).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        userId: person.id,
        role: 'owner',
      },
    ]);

    const result = await deleteAccountWithoutWorkspace(db, {
      userId: person.id,
      typedEmail: 'shells@birdseed.example',
    });

    expect(result).toMatchObject({ ok: false, code: 'sole_owner' });
    const rows = await db.select({ id: user.id }).from(user);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(person.id);
  });
});
