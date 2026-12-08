import { describe, expect, it } from 'vitest';

import { listFlocks } from '@/data-access/flocks';
import {
  buildConversation,
  buildCustomer,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { conversation, customer, flock, flockMember, organization, pigeonhole } from '@/db/schema';

/**
 * Regression for the silent zero-count: a correlated sql`... ${flock.id}`
 * subquery inside a select renders the reference unqualified, where it binds
 * to flock_member's own id column and counts nothing. listFlocks must use a
 * grouped join so the reference stays qualified.
 */
describe('listFlocks member counts', () => {
  it(
    'counts each flock members without a correlated-subquery mis-bind',
    { timeout: 20_000 },
    async () => {
      const t = await testDb();
      const org = buildOrganization();
      await t.db.insert(organization).values(org);
      const hole = buildPigeonhole({ organizationId: org.id });
      await t.db.insert(pigeonhole).values(hole);

      const [first, second] = await t.db
        .insert(flock)
        .values([
          { id: 'flock-first', organizationId: org.id, title: 'First problem' },
          { id: 'flock-second', organizationId: org.id, title: 'Second problem' },
        ])
        .returning();

      // Three members in the first flock, one in the second.
      const memberPlan: { flockId: string; conversationId: string }[] = [];
      for (const [index, f] of [first!, second!].entries()) {
        const count = index === 0 ? 3 : 1;
        for (let i = 0; i < count; i += 1) {
          const customerRow = await t.db
            .insert(customer)
            .values(buildCustomer({ organizationId: org.id, name: `Person ${index}-${i}` }))
            .returning();
          const conversationRow = await t.db
            .insert(conversation)
            .values(
              buildConversation({
                organizationId: org.id,
                pigeonholeId: hole.id,
                customerId: customerRow[0]!.id,
              }),
            )
            .returning();
          memberPlan.push({ flockId: f.id, conversationId: conversationRow[0]!.id });
        }
      }
      await t.db
        .insert(flockMember)
        .values(
          memberPlan.map((plan, index) => ({ ...plan, id: `fm-${index}`, organizationId: org.id })),
        );

      const rows = await listFlocks(t.db, org.id);
      const counts = new Map(rows.map((row) => [row.flock.id, row.memberCount]));
      expect(counts.get(first!.id)).toBe(3);
      expect(counts.get(second!.id)).toBe(1);
    },
  );
});
