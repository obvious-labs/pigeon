/**
 * The Partnerships suggestion banner's gate (woc_empty2, drift report
 * art_z4X5RCAX): an independent checker twice saw the banner — the
 * prototype's "11 messages ... Marisol" copy — render in a fresh, empty
 * workspace. These tests pin the gate with the workspace's own rows
 * (PGlite, the real data path — no seeded workspace, no scripted counts):
 * an empty workspace (no conversations, no mail) never draws the banner,
 * while an established one with this month's How-to pitches still does.
 *
 * The render goes through React's static prerender; only the auth context
 * is stubbed, so the gate's reads hit the real tables.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';

import { conversation, customer, message, pigeonhole, user } from '@/db/schema';
import { buildConversation, buildCustomer, buildMessage, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { ensureWorkspaceForUser } from '@/core/setup/service';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`${what} missing`);
  return value;
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

// The page's other reads (holes, members, counts) run against the real
// PGlite rows via the context's db handle below.
const context = vi.hoisted(() => ({ organizationId: '' as string, db: {} as object }));
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: context.db,
    organizationId: context.organizationId,
    userId: 'user-1',
    member: { role: 'owner' },
  }),
}));

async function renderSettingsPage(): Promise<string> {
  const { default: PigeonholeSettingsPage } = await import('@/app/(app)/pigeonhole-settings/page');
  const { prelude } = await prerender(
    createElement(PigeonholeSettingsPage, {
      searchParams: Promise.resolve({}),
    }),
  );
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

describe('the Partnerships suggestion banner gate (woc_empty2)', () => {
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

  beforeEach(async () => {
    await truncateAll(db);
    // A real first sign-in: the bootstrap creates the workspace with its
    // eight built-in pigeonholes and no conversations — the checker's
    // fresh-workspace state, built by the same code production runs.
    const [wrenRow] = await db.insert(user).values(buildUser()).returning();
    const wren = must(wrenRow, 'user');
    const organization = await ensureWorkspaceForUser(db, {
      id: wren.id,
      email: wren.email,
    });
    context.db = db;
    context.organizationId = organization.id;
  });

  it('never renders the banner in a fresh empty workspace', async () => {
    // DB ground truth first: the workspace holds zero conversations, so
    // any banner render would be the prototype's copy, not the rows'.
    const conversations = await db
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.organizationId, context.organizationId));
    expect(conversations).toHaveLength(0);

    const html = await renderSettingsPage();
    expect(html).not.toContain('Ami suggests a new pigeonhole');
    expect(html).not.toContain('partnership pitches');
    // The screen itself still renders around the absent banner.
    expect(html).toContain('Pigeonholes');
  });

  it('still suggests Partnerships once real How-to pitches back it', async () => {
    // The established-workspace control: one this-month pitch in How-to
    // gives the banner something real to count, so the gate is not just
    // off everywhere.
    const howToRow = await db
      .select({ id: pigeonhole.id })
      .from(pigeonhole)
      .where(
        and(
          eq(pigeonhole.organizationId, context.organizationId),
          eq(pigeonhole.nameKey, 'how-to'),
        ),
      );
    const howTo = must(howToRow[0], 'how-to hole');
    const [custRow] = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: context.organizationId }))
      .returning();
    const cust = must(custRow, 'customer');
    const cnvRow = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: context.organizationId,
          pigeonholeId: howTo.id,
          customerId: cust.id,
          subject: 'Partnership idea',
        }),
      )
      .returning();
    const cnv = must(cnvRow[0], 'conversation');
    await db.insert(message).values(
      buildMessage({
        organizationId: context.organizationId,
        conversationId: cnv.id,
        body: "Let's partner on integrations this quarter.",
      }),
    );

    const html = await renderSettingsPage();
    expect(html).toContain('Ami suggests a new pigeonhole');
    expect(html).toContain(
      '1 message filed under How-to this month was really a partnership pitch.',
    );
  });
});
