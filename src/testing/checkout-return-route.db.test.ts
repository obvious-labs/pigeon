import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingAdapter } from '@/integrations/billing/types';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

// The route's collaborators are mocked at their seams: the session is
// what the auth helper hands back, the db is this file's PGlite, and the
// billing connector is a double the test controls. Everything between —
// the owner gating, the reconciliation call, the redirect — is the
// route's own code.
const mocked = vi.hoisted(() => ({
  session: { user: { id: '', email: '' } },
  db: null as Awaited<ReturnType<typeof testDb>>['db'] | null,
  billing: null as BillingAdapter | null,
}));

vi.mock('@/auth/session', () => ({
  requireAuthSession: () => Promise.resolve(mocked.session),
}));
vi.mock('@/db', () => ({
  getDb: () => Promise.resolve(mocked.db),
}));
vi.mock('@/core/billing/connector', () => ({
  defaultBillingConnector: () =>
    Promise.resolve({ billing: mocked.billing, mode: 'emulated' as const }),
}));

import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { member, organization, user } from '@/db/schema';
import { createBillingConnector } from '@/integrations/billing';
import { createBillingDouble } from '@/emulated/billing-double';
import { startCheckout } from '@/core/billing/service';
import { getCard, listInvoices, getSubscription } from '@/data-access/billing';
import { GET } from '@/app/api/billing/checkout-return/route';

const OWNER = {
  ownerEmail: 'wren@birdseed.example',
  ownerName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  returnUrl: 'http://localhost:3000/billing',
};

const RETURN_URL = 'http://localhost:3000/api/billing/checkout-return';

describe('GET /api/billing/checkout-return', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let billing: ReturnType<typeof createBillingConnector>;
  let orgId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    billing = createBillingConnector('emulated', createBillingDouble());
    mocked.db = db;
    mocked.billing = billing;
    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgs[0]!.id;
    const users = await db
      .insert(user)
      .values(buildUser({ email: OWNER.ownerEmail }))
      .returning();
    await db
      .insert(member)
      .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'owner' }));
    mocked.session = { user: { id: users[0]!.id, email: OWNER.ownerEmail } };
  });

  afterAll(async () => {
    await client.close();
  });

  it('reconciles the return: paid Flock, invoice row, and the banner event redirect (W-70, W-73)', async () => {
    const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
    const response = await GET(new Request(`${RETURN_URL}?session_id=${sessionId}`));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/billing?event=card_added');
    expect(await listInvoices(db, orgId)).toHaveLength(1);
    expect((await getSubscription(db, orgId))?.plan).toBe('flock');
  });

  it('a non-owner return writes nothing and lands on the page (W-76)', async () => {
    const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
    // A teammate signed in on the same browser: the checkout waits for the
    // owner or the webhook, and the page draws the row's true state.
    const users = await db
      .insert(user)
      .values(buildUser({ email: 'teammate@birdseed.example' }))
      .returning();
    await db
      .insert(member)
      .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'member' }));
    mocked.session = { user: { id: users[0]!.id, email: 'teammate@birdseed.example' } };
    const response = await GET(new Request(`${RETURN_URL}?session_id=${sessionId}`));
    expect(response.headers.get('location')).toBe('http://localhost:3000/billing');
    expect(await listInvoices(db, orgId)).toEqual([]);
    expect((await getSubscription(db, orgId))?.plan).toBe('fledgling');
    expect(await getCard(db, orgId)).toBeUndefined();
  });

  it('a return with no session (a cancelled checkout) writes nothing', async () => {
    const response = await GET(new Request(RETURN_URL));
    expect(response.headers.get('location')).toBe('http://localhost:3000/billing');
    expect(await listInvoices(db, orgId)).toEqual([]);
    // No checkout ran, so not even a subscription row exists.
    expect(await getSubscription(db, orgId)).toBeUndefined();
  });

  it('never applies another workspace\u2019s checkout session', async () => {
    const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
    // A second workspace's owner returns with the first one's session.
    const otherUsers = await db
      .insert(user)
      .values(buildUser({ email: 'other@birdseed.example' }))
      .returning();
    const otherOrgs = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Other Seed' }))
      .returning();
    await db.insert(member).values(
      buildMember({
        organizationId: otherOrgs[0]!.id,
        userId: otherUsers[0]!.id,
        role: 'owner',
      }),
    );
    mocked.session = {
      user: { id: otherUsers[0]!.id, email: 'other@birdseed.example' },
    };
    const response = await GET(new Request(`${RETURN_URL}?session_id=${sessionId}`));
    expect(response.headers.get('location')).toBe('http://localhost:3000/billing');
    expect(await listInvoices(db, orgId)).toEqual([]);
    expect(await listInvoices(db, otherOrgs[0]!.id)).toEqual([]);
  });
});
