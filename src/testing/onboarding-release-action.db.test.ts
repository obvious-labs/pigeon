import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// The action's guard is what this file tests: the session-reading context
// helper is replaced (a db test has no session cookie to read), while the
// role gate itself stays the real requireRole — the same function
// workspace.test.ts covers, exercised here through the action's call site.
const requireWorkspaceContext = vi.hoisted(() => vi.fn());
vi.mock('@/auth/workspace', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, requireWorkspaceContext };
});

import { releaseAction } from '@/app/onboarding/actions';
import { RoleRefusedError } from '@/auth/workspace';
import { ensureWorkspaceForUser, getSetupState } from '@/core/setup/service';
import { listPigeonholes, updatePigeonholeAutonomy } from '@/data-access/setup';
import { buildUser, buildMember } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, user } from '@/db/schema';

/**
 * The onboarding actions over PGlite (OD-9 S-2): the release is the one
 * privileged action — refused for a member, replay-safe for the owner —
 * while the gate itself is the shared requireRole (W-76).
 */
describe('onboarding release action (OD-9 S-2)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let userId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values(buildUser()).returning();
    userId = users[0]!.id;
    requireWorkspaceContext.mockReset();
  });

  it('refuses a member calling the release with the shared RoleRefusedError', async () => {
    const organization = await ensureWorkspaceForUser(db, {
      id: userId,
      email: 'ops@acme.example',
    });
    // An invited teammate (W-61's invitation grants role 'member'): signed
    // in, in the workspace, but not the person who may take the leash off.
    const invited = await db.insert(user).values(buildUser()).returning();
    const invitedId = invited[0]!.id;
    await db
      .insert(member)
      .values(buildMember({ organizationId: organization.id, userId: invitedId, role: 'member' }));
    const invitedMember = (
      await db
        .select()
        .from(member)
        .where(and(eq(member.organizationId, organization.id), eq(member.userId, invitedId)))
    )[0]!;
    requireWorkspaceContext.mockResolvedValue({
      db,
      organizationId: organization.id,
      userId: invitedId,
      member: invitedMember,
    });

    await expect(releaseAction('ask_first')).rejects.toBeInstanceOf(RoleRefusedError);
    // And the refusal wrote nothing: setup is not finished.
    const after = await getSetupState(db, organization.id);
    expect(after?.finished).toBe(false);
  });

  it('lets the owner release, and a replay preserves the autonomy set in Pigeonholes settings', async () => {
    const organization = await ensureWorkspaceForUser(db, {
      id: userId,
      email: 'ops@acme.example',
    });
    const ownerMember = (
      await db
        .select()
        .from(member)
        .where(and(eq(member.organizationId, organization.id), eq(member.userId, userId)))
    )[0]!;
    requireWorkspaceContext.mockResolvedValue({
      db,
      organizationId: organization.id,
      userId,
      member: ownerMember,
    });

    // The owner tunes Urgent to Send in Pigeonholes settings (W-45) before
    // releasing everything else at Ask first.
    const holes = await listPigeonholes(db, organization.id);
    const urgent = holes.find((hole) => hole.nameKey === 'urgent')!;
    await updatePigeonholeAutonomy(db, {
      organizationId: organization.id,
      pigeonholeId: urgent.id,
      autonomy: 'send',
    });

    const result = await releaseAction('ask_first');
    expect(result.ok).toBe(true);
    expect(result.ok && result.url).toBe('/onboarding?released=1');

    // The tuned hole keeps the level the owner chose in settings; every
    // hole still on its seed default takes the release's starting choice.
    const after = await listPigeonholes(db, organization.id);
    expect(after.find((hole) => hole.nameKey === 'urgent')?.autonomy).toBe('send');
    expect(after.find((hole) => hole.nameKey === 'billing')?.autonomy).toBe('ask_first');
    expect(after.find((hole) => hole.nameKey === 'how-to')?.autonomy).toBe('ask_first');
    const state = await getSetupState(db, organization.id);
    expect(state?.finished).toBe(true);
  });
});
