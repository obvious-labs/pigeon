/**
 * The queue row's chip against a real (PGlite) database: the holding-line
 * flag (0028's column, backfilled by 0030) reaching the row as exactly one
 * chip. The production finding (Dec 10): a fresh chat row sorted to Needs a
 * human with Ami's holding line as the last reply rendered two "Ami stepped
 * back" chips — the orange status chip and the solid reason chip, the same
 * words twice — while legacy rows rendered the green "Sent by Ami" chip
 * beside the solid one. One chip per row, whatever the message's age.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { listQueueRows } from '@/data-access/queue';
import { toConversationRow } from './rows';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { conversation, customer, message, organization, pigeonhole } from '@/db/schema';

/** Ami's standing holding line (visitor.ts W-3 copy). */
const HOLDING_LINE_COPY =
  'Hi, thanks for writing in. I’ve passed your message to the team, and a person will answer within one business day.';

describe('the queue row chip for holding-line rows (AL-7, seeded PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let customerId: string;
  let holeId: string;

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
    const orgRows = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgRows[0]!.id;
    const customerRows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    customerId = customerRows[0]!.id;
    const holeRows = await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId, nameKey: 'needs-a-human' }))
      .returning();
    holeId = holeRows[0]!.id;
  });

  /** One conversation whose last outgoing reply is the given message. */
  async function seedReplyingConversation(
    handoffReason: string | null,
    reply: {
      body: string;
      sentByType: string;
      isHoldingReply?: boolean;
    },
  ): Promise<string> {
    const rows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          handoffReason,
        }),
      )
      .returning();
    const conversationId = rows[0]!.id;
    await db.insert(message).values(
      buildMessage({
        conversationId,
        organizationId: orgId,
        direction: 'outgoing',
        channel: 'chat',
        body: reply.body,
        sentByType: reply.sentByType,
        isHoldingReply: reply.isHoldingReply,
      }),
    );
    return conversationId;
  }

  async function chipFor(conversationId: string) {
    const rows = await listQueueRows(db, { organizationId: orgId });
    const raw = rows.find((row) => row.conversation.id === conversationId);
    expect(raw, 'queue row').toBeDefined();
    return toConversationRow(raw!);
  }

  it('a fresh holding-line row carries exactly one chip — the stepped-back words (AL-7)', async () => {
    // The visitor-4a3a0250 shape: a chat question sorted to Needs a human,
    // Ami's holding line the last reply, the flag written at insert time.
    // The ami_stepped_back handoff reason stands beside it — the reason
    // chip must not repeat the status chip's words as a second chip.
    const id = await seedReplyingConversation('ami_stepped_back', {
      body: HOLDING_LINE_COPY,
      sentByType: 'ami',
      isHoldingReply: true,
    });

    const row = await chipFor(id);
    expect(row.chip).toBe('Ami stepped back');
    expect(row.reasonChip).toBeNull();
  });

  it('a backfilled legacy row reads the same — one chip, however old the message (AL-7)', async () => {
    // 0030 leaves a legacy holding line with the same stored shape the
    // fresh row has (flag true, reason ami_stepped_back), so the chip
    // cannot tell the row's age — and must not try to.
    const id = await seedReplyingConversation('ami_stepped_back', {
      body: HOLDING_LINE_COPY,
      sentByType: 'ami',
      isHoldingReply: true,
    });

    const row = await chipFor(id);
    expect(row.chip).toBe('Ami stepped back');
    expect(row.reasonChip).toBeNull();
  });

  it('a step-back reason chip still renders when it adds words the status chip lacks (W-34)', async () => {
    const id = await seedReplyingConversation('contract_question', {
      body: HOLDING_LINE_COPY,
      sentByType: 'ami',
      isHoldingReply: true,
    });

    const row = await chipFor(id);
    expect(row.chip).toBe('Ami stepped back');
    expect(row.reasonChip).toBe('Contract question');
  });

  it('a real Ami send keeps its green words and no stepped-back chip (AL-7)', async () => {
    const id = await seedReplyingConversation(null, {
      body: 'Here is the path: Settings > Plan > Pause.',
      sentByType: 'ami',
      isHoldingReply: false,
    });

    const row = await chipFor(id);
    expect(row.chip).toBe('Sent by Ami');
    expect(row.reasonChip).toBeNull();
  });
});
