/**
 * The seed's acceptance tests (decision 0010): reset a fresh PGlite to the
 * demo workspace and assert the exact counts and key rows the prototypes
 * and the criteria name (W-12 and friends). These run on the real migrations
 * and the same tables the data-access layer reads.
 */
import { and, eq } from 'drizzle-orm';
import { describe, expect, beforeAll, test } from 'vitest';

import {
  amiDraft,
  conversation,
  connector,
  customer,
  flock,
  flockMember,
  handoff,
  invoice,
  message,
  subscription,
} from '@/db/schema';
import { resetWorkspace } from './seedWorkspace';
import { connectorsForSeed } from './data';
import { testDb, type TestDb } from '@/testing/testDb';

let harness: TestDb;

beforeAll(async () => {
  harness = await testDb();
  await resetWorkspace(harness.db);
});

/** Unwrap a single-row query, failing the test if the row is missing. */
function must<T>(row: T | undefined, what: string): T {
  if (row === undefined) {
    throw new Error(`expected a row for ${what}`);
  }
  return row;
}

/** The prototype member counts per flock (flocks page, K-1). */
const EXPECTED_MEMBERS: Record<string, number> = {
  'flock-safari-export': 41,
  'flock-dark-mode': 9,
  'flock-login-loop': 6,
  'flock-vat-number': 14,
  'flock-slack-notifications': 8,
};

/** Count open conversations in one hole by its seed id. */
async function holeCount(key: string): Promise<number> {
  const rows = await harness.db
    .select({ id: conversation.id, status: conversation.status })
    .from(conversation)
    .where(eq(conversation.pigeonholeId, `ph-${key}`));
  return rows.filter((r) => r.status === 'needs_you').length;
}

describe('Bird Seed workspace (Q-6)', () => {
  test('W-12: the seven inbox queues carry the prototype counts', async () => {
    const expected: Record<string, number> = {
      bug: 12,
      billing: 7,
      how_to: 23,
      feature_request: 9,
      urgent: 2,
      needs_a_human: 3,
      kind_words: 5,
    };
    for (const [key, count] of Object.entries(expected)) {
      expect(await holeCount(key), `hole ${key}`).toBe(count);
    }
  });

  test('W-12: Shooed holds 64 and the open queues sum to 61', async () => {
    expect(await holeCount('shooed')).toBe(64);
    const open = await harness.db
      .select({ id: conversation.id, status: conversation.status })
      .from(conversation);
    const needsYou = open.filter((r) => r.status === 'needs_you').length;
    // 61 open in the queues + 64 shooed.
    expect(needsYou).toBe(125);
  });

  test('W-12: Ami waits with exactly 6 drafts, including the $58.00 refund', async () => {
    const drafts = await harness.db.select().from(amiDraft).where(eq(amiDraft.status, 'draft'));
    expect(drafts).toHaveLength(6);
    const refund = drafts.find((d) => d.refundAmountCents !== null);
    expect(refund?.refundAmountCents).toBe(5800);
    expect(refund?.conversationId).toBe('cnv-nell-duplicate-charge');
  });

  test('Connectors: all 6 connected', async () => {
    const rows = await harness.db.select().from(connector);
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.state === 'connected')).toBe(true);
  });

  test('Flocks: 3 in the air, 2 landed, with the prototype member counts', async () => {
    const rows = await harness.db.select().from(flock);
    expect(rows).toHaveLength(5);
    expect(rows.filter((f) => f.status === 'in_the_air')).toHaveLength(3);
    expect(rows.filter((f) => f.status === 'landed')).toHaveLength(2);
    const memberships = await harness.db.select().from(flockMember);
    expect(memberships).toHaveLength(41 + 9 + 6 + 14 + 8);
    for (const f of rows) {
      const members = memberships.filter((m) => m.flockId === f.id);
      const size = EXPECTED_MEMBERS[f.id];
      if (size === undefined) {
        throw new Error(`no expected member size for ${f.id}`);
      }
      expect(members, f.id).toHaveLength(size);
    }
  });

  test('Billing: the Flock plan at $145.00 a month, three paid invoices', async () => {
    const subs = await harness.db.select().from(subscription);
    expect(subs).toHaveLength(1);
    const sub = must(subs[0], 'subscription');
    expect(sub.plan).toBe('flock');
    expect(sub.seatCount).toBe(5);
    expect(sub.priceCents).toBe(14500);
    expect(sub.currentPeriodEnd?.toISOString().slice(0, 10)).toBe('2026-12-18');
    const bills = await harness.db.select().from(invoice);
    expect(bills).toHaveLength(3);
    expect(bills.every((i) => i.amountCents === 14500 && i.status === 'paid')).toBe(true);
  });

  test('W-34: each open Needs a human row carries its reason chip', async () => {
    const expected: Record<string, string> = {
      'cnv-viktor-renewal-terms': 'contract_question',
      'cnv-paola-data-deletion': 'upset_twice',
      'cnv-emeka-security-questionnaire': 'legal_and_security',
    };
    for (const [id, reason] of Object.entries(expected)) {
      const rows = await harness.db
        .select({ handoffReason: conversation.handoffReason, status: conversation.status })
        .from(conversation)
        .where(eq(conversation.id, id));
      const row = must(rows[0], id);
      expect(row.status, id).toBe('needs_you');
      expect(row.handoffReason, id).toBe(reason);
    }
  });

  test('Key rows: Nell, the handoffs, and the snoozed customer', async () => {
    // Nell Abara at Fieldnote Studio, on the Team plan with 3 seats.
    const nells = await harness.db.select().from(customer).where(eq(customer.id, 'cus-nell-abara'));
    expect(nells).toHaveLength(1);
    const nell = must(nells[0], 'Nell Abara');
    expect(nell.company).toBe('Fieldnote Studio');
    expect(nell.plan).toBe('studio');
    expect(nell.seats).toBe(2);

    // Seven Needs a human conversations carry handoff records: the three
    // open ones the prototypes draw, plus four the team completed (W-41's
    // "6 handed" day stat needs the completed ones).
    const handoffs = await harness.db.select().from(handoff);
    expect(handoffs).toHaveLength(7);
    const legal = handoffs.find((h) => h.conversationId === 'cnv-viktor-renewal-terms');
    expect(legal?.theRule).toContain('anything legal or about contracts goes to a human');

    // Malin Ostrander is snoozed until 9:00 AM UTC on a day still ahead —
    // the seed rolls the pinned demo date forward so the snooze never goes
    // stale (queue membership reads snoozedUntil against now, W-17).
    const malins = await harness.db
      .select()
      .from(conversation)
      .where(eq(conversation.id, 'cnv-malin-pause-plan'));
    expect(malins).toHaveLength(1);
    const malin = must(malins[0], 'Malin Ostrander');
    expect(malin.snoozedUntil).not.toBeNull();
    expect(malin.snoozedUntil!.getTime()).toBeGreaterThan(Date.now());
    expect(malin.snoozedUntil!.toISOString().slice(11, 16)).toBe('09:00');
  });

  test('W-30: the low-confidence conversation carries its alternative hole', async () => {
    // Cedric Quennell sits under the confidence threshold, so Ami did not
    // draft, and the conversation screen's unsure verdict reads the
    // two-hole sentence: "It could be How-to or Feature request ..." and the
    // alternative only renders when the row sets sort_alternative_id.
    // answer.html draws the unsure state with How-to as the second hole.
    const cedrics = await harness.db
      .select()
      .from(conversation)
      .where(eq(conversation.id, 'cnv-cedric-weekend-rates'));
    expect(cedrics).toHaveLength(1);
    const cedric = must(cedrics[0], 'Cedric Quennell');
    expect(cedric.pigeonholeId).toBe('ph-feature_request');
    expect(cedric.sortAlternativeId).toBe('ph-how_to');

    // The unsure state is Cedric's alone: the prototypes draw exactly one
    // low-confidence verdict, so no other row may carry an alternative.
    const alternatives = await harness.db
      .select({ id: conversation.id })
      .from(conversation)
      .where(
        and(
          eq(conversation.pigeonholeId, 'ph-feature_request'),
          eq(conversation.sortAlternativeId, 'ph-how_to'),
        ),
      );
    expect(alternatives.map((r) => r.id)).toEqual(['cnv-cedric-weekend-rates']);
  });

  test('W-40: every handoff holds the customer with exactly one holding reply', async () => {
    // The class PR #82 closed for Paola: no conversation may land in
    // Needs a human without Ami's holding reply, sent exactly once. The
    // seed writes one holding message per handoff, at the handoff's
    // holdingReplySentAt, and the reply names who will follow up.
    const notes = await harness.db
      .select({
        id: handoff.id,
        conversationId: handoff.conversationId,
        holdingReplySentAt: handoff.holdingReplySentAt,
        holdingReplyBody: handoff.holdingReplyBody,
      })
      .from(handoff);
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      expect(note.holdingReplySentAt, `handoff ${note.id} sent no holding reply`).not.toBeNull();
      expect(note.holdingReplyBody, `handoff ${note.id} has no holding words`).not.toBeNull();
      const holds = await harness.db
        .select({ id: message.id, body: message.body })
        .from(message)
        .where(
          and(
            eq(message.conversationId, note.conversationId),
            eq(message.sentByType, 'ami'),
            eq(message.direction, 'outgoing'),
            eq(message.createdAt, note.holdingReplySentAt as Date),
          ),
        );
      expect(holds, `handoff ${note.id} must hold the customer exactly once`).toHaveLength(1);
      // Each reply promises the follow-up: the words differ per customer
      // (the prototypes draw Viktor's and Paola's), the promise is the class.
      expect(must(holds[0], `holding reply for ${note.id}`).body).toMatch(/today/);
    }
  });

  test('K-4: the flocks carry the prototype teams chips', async () => {
    // The flock detail screen's teams chip counts the distinct companies
    // across the flock's members (teamsChipLabel). The prototype draws
    // "29 teams" on the Safari flock, "9 teams" on Dark mode, "14 teams" on
    // the VAT flock and "8 teams" on Slack notifications (flock.html); the
    // login-loop detail screen is not drawn, and one team per person keeps
    // it consistent.
    const expectedTeams: Record<string, number> = {
      'flock-safari-export': 29,
      'flock-dark-mode': 9,
      'flock-login-loop': 6,
      'flock-vat-number': 14,
      'flock-slack-notifications': 8,
    };
    const memberships = await harness.db
      .select({ flockId: flockMember.flockId, company: customer.company })
      .from(flockMember)
      .innerJoin(conversation, eq(conversation.id, flockMember.conversationId))
      .innerJoin(customer, eq(customer.id, conversation.customerId));
    expect(memberships.length).toBe(41 + 9 + 6 + 14 + 8);
    for (const [flockId, count] of Object.entries(expectedTeams)) {
      const companies = memberships
        .filter((m) => m.flockId === flockId)
        .map((m) => m.company)
        .filter((company) => company !== null && company !== '');
      expect(new Set(companies).size, `teams chip on ${flockId}`).toBe(count);
    }
  });

  test('Reset is idempotent: resetting twice leaves the same counts', async () => {
    await resetWorkspace(harness.db);
    expect(await holeCount('bug')).toBe(12);
    expect(await holeCount('shooed')).toBe(64);
    const drafts = await harness.db.select().from(amiDraft).where(eq(amiDraft.status, 'draft'));
    expect(drafts).toHaveLength(6);
  });
});

/**
 * GH-1 (todo_OYwI6hF9): the connector draw is mode-aware. A deployed
 * seed must not write a Connected birdseed/app GitHub row — the gateway
 * there calls real GitHub, which 404s that repository. Emulated contexts
 * keep the demo draw (W-12: Connectors 6 of 6).
 */
describe('the mode-aware connector draw (GH-1, todo_OYwI6hF9)', () => {
  const githubRow = async (db: TestDb['db']) => {
    const rows = await db.select().from(connector).where(eq(connector.kind, 'github'));
    return rows[0] ?? null;
  };

  test('seeds the GitHub row not_connected, with no account or scopes, in a deployed environment', async () => {
    const deployed = await testDb();
    const summary = await resetWorkspace(deployed.db, { deployedConnectors: true });
    // Six rows stay seeded; the count is honest because the row is.
    expect(summary.connectors).toBe(6);
    const github = await githubRow(deployed.db);
    expect(github?.state).toBe('not_connected');
    expect(github?.externalAccount).toBeNull();
    expect(github?.scopes).toBeNull();
    const rows = await deployed.db.select().from(connector);
    const others = rows.filter((row) => row.kind !== 'github');
    expect(others.every((row) => row.state === 'connected')).toBe(true);
  });

  test('keeps the emulated demo draw connected (W-12: Connectors 6 of 6)', async () => {
    const github = await githubRow(harness.db);
    expect(github?.state).toBe('connected');
    expect(github?.externalAccount).toBe('birdseed/app');
  });

  test('the seed data itself carries the switch', () => {
    expect(connectorsForSeed(false).find((c) => c.kind === 'github')?.state).toBe('connected');
    expect(connectorsForSeed(true).find((c) => c.kind === 'github')?.state).toBe('not_connected');
    expect(connectorsForSeed(true)).toHaveLength(6);
  });
});
