/**
 * The workspace deletion core's paths (issue #332): the gate's words, the
 * typed-name match, and the service's refusals over PGlite. The cascade's
 * breadth is pinned in the db test.
 */
// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  DELETE_WORKSPACE_CONFIRM,
  DELETE_WORKSPACE_MISMATCH,
  deleteWorkspace,
  deleteWorkspaceFieldLabel,
  deleteWorkspaceTitle,
  deleteWorkspaceWords,
  workspaceNameMatches,
} from './deletion';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { truncateAll } from '@/db/seed/helpers';
import { member, organization, user } from '@/db/schema';

describe('the workspace deletion words', () => {
  it('say what goes, what stays, and that there is no way back', () => {
    const words = deleteWorkspaceWords('Bird Seed');
    expect(words).toContain('Deleting Bird Seed removes everyone\u2019s access');
    expect(words).toContain('every connector and the credentials they hold');
    expect(words).toContain('the Ami configuration');
    expect(words).toContain('Your own account is not deleted');
    expect(words).toContain('every seat frees at once');
    expect(words).toContain('There is no way back.');
  });

  it('ask for the workspace name and refuse a mismatch plainly', () => {
    expect(deleteWorkspaceTitle('Bird Seed')).toBe('Delete Bird Seed?');
    expect(deleteWorkspaceFieldLabel('Bird Seed')).toBe('Type "Bird Seed" to confirm');
    expect(DELETE_WORKSPACE_CONFIRM).toBe('Delete this workspace');
    expect(DELETE_WORKSPACE_MISMATCH).toContain('Nothing was deleted');
  });

  it('match the typed name exactly, forgiving only a trim', () => {
    expect(workspaceNameMatches('Bird Seed', 'Bird Seed')).toBe(true);
    expect(workspaceNameMatches(' Bird Seed ', 'Bird Seed')).toBe(true);
    expect(workspaceNameMatches('bird seed', 'Bird Seed')).toBe(false);
    expect(workspaceNameMatches('Bird Seed!', 'Bird Seed')).toBe(false);
  });
});

describe('the workspace deletion service', () => {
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

  async function seedWorkspace(): Promise<{ organizationId: string; ownerId: string }> {
    await truncateAll(db);
    const owner = (await db.insert(user).values([buildUser()]).returning())[0]!;
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db.insert(member).values([
      {
        id: crypto.randomUUID(),
        organizationId: org.id,
        userId: owner.id,
        role: 'owner',
      },
    ]);
    return { organizationId: org.id, ownerId: owner.id };
  }

  it('deletes the workspace on the typed name', async () => {
    const { organizationId, ownerId } = await seedWorkspace();
    const result = await deleteWorkspace(db, {
      organizationId,
      typedName: 'Bird Seed',
      actorUserId: ownerId,
    });
    expect(result).toEqual({ ok: true });
    const orgs = await db.select({ id: organization.id }).from(organization);
    expect(orgs).toHaveLength(0);
  });

  it('refuses a mismatched name without deleting anything', async () => {
    const { organizationId, ownerId } = await seedWorkspace();
    const result = await deleteWorkspace(db, {
      organizationId,
      typedName: 'Bird Seed!',
      actorUserId: ownerId,
    });
    expect(result).toEqual({ ok: false, code: 'name_mismatch' });
    const orgs = await db.select({ id: organization.id }).from(organization);
    expect(orgs).toHaveLength(1);
  });

  it('refuses an unknown workspace', async () => {
    await seedWorkspace();
    const result = await deleteWorkspace(db, {
      organizationId: 'org-not-here',
      typedName: 'Bird Seed',
      actorUserId: null,
    });
    expect(result).toEqual({ ok: false, code: 'not_found' });
  });
});
