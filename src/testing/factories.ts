/**
 * Row factories for tests and the future seed. They build valid rows with
 * generated ids, so a test states only what it varies (AGENTS.md: factories
 * live in src/testing so tests and the seed share them).
 */
import { randomUUID } from 'node:crypto';

import type {
  activityLog,
  amiDraft,
  conversation,
  customer,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

/**
 * Overlay test overrides onto base values. Factories guarantee only what
 * their base object states; callers supply required foreign keys through
 * overrides. The cast is the factory's contract, in one place.
 */
function withOverrides<T>(base: Partial<T>, overrides: Partial<T> = {}): T {
  return { ...base, ...overrides } as T;
}

export function buildUser(
  overrides: Partial<typeof user.$inferInsert> = {},
): typeof user.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      name: 'Wren Castellanos',
      email: `wren-${randomUUID()}@birdseed.example`,
    },
    overrides,
  );
}

export function buildOrganization(
  overrides: Partial<typeof organization.$inferInsert> = {},
): typeof organization.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      name: 'Bird Seed',
      slug: `bird-seed-${randomUUID().slice(0, 8)}`,
    },
    overrides,
  );
}

export function buildMember(
  overrides: Partial<typeof member.$inferInsert> = {},
): typeof member.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      role: 'owner',
    },
    overrides,
  );
}

export function buildPigeonhole(
  overrides: Partial<typeof pigeonhole.$inferInsert> = {},
): typeof pigeonhole.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      name: 'Billing',
      nameKey: 'billing',
    },
    overrides,
  );
}

export function buildCustomer(
  overrides: Partial<typeof customer.$inferInsert> = {},
): typeof customer.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      name: 'Nell Abara',
      email: `nell-${randomUUID()}@fieldnote.example`,
      company: 'Fieldnote Studio',
    },
    overrides,
  );
}

export function buildConversation(
  overrides: Partial<typeof conversation.$inferInsert> = {},
): typeof conversation.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      subject: 'I was charged twice this month',
    },
    overrides,
  );
}

export function buildMessage(
  overrides: Partial<typeof message.$inferInsert> = {},
): typeof message.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      direction: 'incoming',
      channel: 'gmail',
      body: 'Hi, I was charged twice this month.',
    },
    overrides,
  );
}

export function buildActivityLogEntry(
  overrides: Partial<typeof activityLog.$inferInsert> = {},
): typeof activityLog.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      action: 'sorted',
      actorType: 'ami',
    },
    overrides,
  );
}

export function buildAmiDraft(
  overrides: Partial<typeof amiDraft.$inferInsert> = {},
): typeof amiDraft.$inferInsert {
  return withOverrides(
    {
      id: randomUUID(),
      body: 'Here is a starting point for your reply.',
      status: 'draft',
    },
    overrides,
  );
}
