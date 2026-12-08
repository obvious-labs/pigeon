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
  invitation,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

export function buildUser(overrides: Partial<typeof user.$inferInsert> = {}): typeof user.$inferInsert {
  return {
    id: randomUUID(),
    name: 'Wren Castellanos',
    email: `wren-${randomUUID()}@birdseed.example`,
    ...overrides,
  };
}

export function buildOrganization(
  overrides: Partial<typeof organization.$inferInsert> = {},
): typeof organization.$inferInsert {
  return {
    id: randomUUID(),
    name: 'Bird Seed',
    slug: `bird-seed-${randomUUID().slice(0, 8)}`,
    ...overrides,
  };
}

export function buildPigeonhole(
  overrides: Partial<typeof pigeonhole.$inferInsert> = {},
): typeof pigeonhole.$inferInsert {
  return {
    id: randomUUID(),
    name: 'Billing',
    nameKey: 'billing',
    ...overrides,
  };
}

export function buildCustomer(
  overrides: Partial<typeof customer.$inferInsert> = {},
): typeof customer.$inferInsert {
  return {
    id: randomUUID(),
    name: 'Nell Abara',
    email: `nell-${randomUUID()}@fieldnote.example`,
    company: 'Fieldnote Studio',
    ...overrides,
  };
}

export function buildConversation(
  overrides: Partial<typeof conversation.$inferInsert> = {},
): typeof conversation.$inferInsert {
  return {
    id: randomUUID(),
    subject: 'I was charged twice this month',
    ...overrides,
  };
}

export function buildMessage(
  overrides: Partial<typeof message.$inferInsert> = {},
): typeof message.$inferInsert {
  return {
    id: randomUUID(),
    direction: 'incoming',
    channel: 'gmail',
    body: 'Hi, I was charged twice this month.',
    ...overrides,
  };
}

export function buildAmiDraft(
  overrides: Partial<typeof amiDraft.$inferInsert> = {},
): typeof amiDraft.$inferInsert {
  return {
    id: randomUUID(),
    body: 'Hi Nell, I found the double charge and have refunded it.',
    ...overrides,
  };
}

export function buildActivityLogEntry(
  overrides: Partial<typeof activityLog.$inferInsert> = {},
): typeof activityLog.$inferInsert {
  return {
    id: randomUUID(),
    action: 'sorted',
    actorType: 'ami',
    ...overrides,
  };
}

export function buildInvitation(
  overrides: Partial<typeof invitation.$inferInsert> = {},
): typeof invitation.$inferInsert {
  return {
    id: randomUUID(),
    email: `new-${randomUUID()}@birdseed.example`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}
