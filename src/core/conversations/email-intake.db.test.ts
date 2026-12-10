/**
 * Email intake against a real (PGlite) database: one message becomes one
 * conversation in the workspace that owns the recipient address, replies
 * with the same thread id join it (C-3), redelivery changes nothing, and
 * an unmapped address (or a disconnected connector) lands nowhere.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { eq } from 'drizzle-orm';

import {
  intakeEmail,
  intakeEmailWebhook,
  isUniqueViolation,
  subjectFromEmail,
  senderName,
} from './email-intake';
import { createEmailIntakeMessage } from '@/data-access/email-intake';
import { createAmiDouble } from '@/emulated/ami-double';
import { approveDraftForSend } from '@/core/ami/send';
import {
  getConversation,
  markConversationTakenOver,
  moveConversationState,
} from '@/data-access/conversations';
import { buildOrganization, buildPigeonhole, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  amiDraft,
  conversation,
  connector,
  customer,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

describe('email intake (PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let wrenId: string;
  let holeId: string;
  let needsHumanId: string;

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
    const orgRows = await db
      .insert(organization)
      .values(
        buildOrganization({
          supportAddress: 'support@birdseed.example',
          // The W-9 leash: Ami works only after setup finished. These tests
          // exercise the arrival pipeline, so the workspace is past setup.
          setupFinishedAt: new Date(),
        }),
      )
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    const userRows = await db
      .insert(user)
      .values(buildUser({ name: 'Wren Castellanos' }))
      .returning();
    wrenId = must(userRows[0], 'Wren').id;

    const holeRows = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({
          organizationId: orgId,
          name: 'How-to',
          nameKey: 'how-to',
          sortOrder: 0,
        }),
        buildPigeonhole({
          organizationId: orgId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          sortOrder: 7,
        }),
      ])
      .returning();
    holeId = must(
      holeRows.find((hole) => hole.nameKey === 'how-to'),
      'How-to',
    ).id;
    needsHumanId = must(
      holeRows.find((hole) => hole.nameKey === 'needs-a-human'),
      'Needs a human',
    ).id;

    await db.insert(connector).values({
      id: 'cnx-gmail-birdseed',
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'support@birdseed.example',
    });
  });

  it('creates a conversation in the right workspace with the sender as customer', async () => {
    const result = await intakeEmail(db, {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'Support@Birdseed.example',
      subject: 'I was charged twice this month',
      body: 'My card was charged on the 1st and again on the 2nd.',
      messageId: 'm1',
      receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
    });

    expect(result).toMatchObject({ ok: true, organizationId: orgId, created: true });
    if (!result.ok) return;

    const conv = must(
      (
        await db
          .select()
          .from(conversation)
          .where(eq(conversation.id, result.conversationId))
          .limit(1)
      )[0],
      'conversation',
    );
    expect(conv.organizationId).toBe(orgId);
    expect(conv.status).toBe('needs_you');
    expect(conv.subject).toBe('I was charged twice this month');

    const sender = must(
      (await db.select().from(customer).where(eq(customer.id, conv.customerId)).limit(1))[0],
      'customer',
    );
    expect(sender.email).toBe('nell.abara@fieldnote.example');
    expect(sender.name).toBe('Nell Abara');

    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, result.conversationId));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      direction: 'incoming',
      channel: 'gmail',
      body: 'My card was charged on the 1st and again on the 2nd.',
      externalThreadId: 'm1',
    });
  });

  it('routes mail for the same address in a second workspace to that workspace', async () => {
    const otherRows = await db
      .insert(organization)
      .values(
        buildOrganization({
          supportAddress: 'help@northwind.example',
          // Two workspaces: the same sender writes to a different address,
          // and the mail must land in the second workspace, not the first.
        }),
      )
      .returning();
    const otherOrgId = must(otherRows[0], 'second organization').id;
    await db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: otherOrgId, sortOrder: 0 }));
    await db.insert(connector).values({
      id: 'cnx-gmail-northwind',
      organizationId: otherOrgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'help@northwind.example',
    });

    const result = await intakeEmail(db, {
      from: 'Viktor Sor <viktor@fieldnote.example>',
      to: 'help@northwind.example',
      subject: 'Export stuck on processing',
      body: 'The CSV export has been processing for an hour.',
      messageId: 'm2',
      receivedAt: new Date().toISOString(),
    });

    expect(result).toMatchObject({ ok: true, organizationId: otherOrgId, created: true });
  });

  it('does not land mail for an unmapped address anywhere', async () => {
    const before = await db.select().from(conversation);
    const result = await intakeEmail(db, {
      from: 'Stranger <stranger@nowhere.example>',
      to: 'sales@unmapped.example',
      subject: 'Anyone there?',
      body: 'This address belongs to no workspace.',
      messageId: 'm3',
      receivedAt: new Date().toISOString(),
    });
    expect(result).toEqual({ ok: false, reason: 'unknown_recipient' });
    expect(await db.select().from(conversation)).toEqual(before);
    expect(await db.select().from(customer)).toEqual([]);
  });

  it('does not land mail when the workspace has no connected Gmail connector', async () => {
    await db
      .update(connector)
      .set({ state: 'not_connected' })
      .where(eq(connector.id, 'cnx-gmail-birdseed'));
    const before = await db.select().from(conversation);
    const result = await intakeEmail(db, {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Hello?',
      body: 'The connector is off.',
      messageId: 'm4',
      receivedAt: new Date().toISOString(),
    });
    expect(result).toEqual({ ok: false, reason: 'connector_not_connected' });
    expect(await db.select().from(conversation)).toEqual(before);
  });

  it('joins a reply with the same thread id to the conversation (C-3)', async () => {
    const first = await intakeEmail(db, {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'I was charged twice this month',
      body: 'My card was charged on the 1st and again on the 2nd.',
      messageId: 'm5',
      threadId: 'th_55',
      receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
    });
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;

    const reply = await intakeEmail(db, {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Re: I was charged twice this month',
      body: 'Any update on the refund?',
      messageId: 'm6',
      threadId: 'th_55',
      receivedAt: new Date('2026-12-01T10:05:00Z').toISOString(),
    });
    expect(reply).toMatchObject({ ok: true, created: false, conversationId: first.conversationId });

    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, first.conversationId));
    expect(messages).toHaveLength(2);
  });

  it('treats a redelivered message as already received (idempotent)', async () => {
    const event = {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'I was charged twice this month',
      body: 'My card was charged on the 1st and again on the 2nd.',
      messageId: 'm7',
      threadId: 'th_77',
      receivedAt: new Date().toISOString(),
    };
    const first = await intakeEmail(db, event);
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;

    const second = await intakeEmail(db, event);
    expect(second).toEqual({
      ok: true,
      organizationId: orgId,
      conversationId: first.conversationId,
      created: false,
    });
    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, first.conversationId));
    expect(messages).toHaveLength(1);
  });

  it('answers a replay by message id even when the delivered body differs', async () => {
    // The C-1 re-walk defect (todo_9oneqsxj): the idempotency key is the
    // provider message id, not the delivered content. A re-delivery whose
    // body differs by a byte — a re-fetched body, a different quoting of
    // the same mail — is still the same email, and must answer created:
    // false without touching the existing conversation.
    const event = {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Round trip',
      body: "Viktor's myna is refusing to sing.",
      messageId: 'm-replay-body',
      threadId: 'th_replay',
      receivedAt: new Date('2026-12-01T12:00:00Z').toISOString(),
    };
    const first = await intakeEmail(db, event);
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;

    const before = await db
      .select()
      .from(conversation)
      .where(eq(conversation.id, first.conversationId));

    const second = await intakeEmail(db, {
      ...event,
      body: "Viktor's myna is refusing to sing. (re-fetched)",
    });
    expect(second).toEqual({
      ok: true,
      organizationId: orgId,
      conversationId: first.conversationId,
      created: false,
    });

    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, first.conversationId));
    expect(messages).toHaveLength(1);
    // Replay changes nothing: the existing conversation row is untouched.
    expect(
      await db.select().from(conversation).where(eq(conversation.id, first.conversationId)),
    ).toEqual(before);
  });

  it('answers a replay by message id when the mail opens a thread (no thread id)', async () => {
    // The BUILD-NOTES recipe's shape: the round trip sends one mail with a
    // fixed --message-id and no --thread-id, twice.
    const event = {
      from: 'Viktor Lendvai <viktor.lendvai@larkspur.example>',
      to: 'support@birdseed.example',
      subject: 'Round trip',
      body: 'Viktor’s myna is refusing to sing.',
      messageId: 'roundtrip-001',
      receivedAt: new Date('2026-12-01T12:00:00Z').toISOString(),
    };
    const first = await intakeEmail(db, event);
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;

    const second = await intakeEmail(db, { ...event, body: 'A differently-fetched body.' });
    expect(second).toEqual({
      ok: true,
      organizationId: orgId,
      conversationId: first.conversationId,
      created: false,
    });
    expect(
      await db.select().from(conversation).where(eq(conversation.organizationId, orgId)),
    ).toHaveLength(1);
  });

  it('stores the provider message id and lets the unique index refuse a duplicate', async () => {
    // The storage-layer arbiter: two deliveries of one message id cannot
    // both store a row, however they race.
    const event = {
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Round trip',
      body: 'One delivery.',
      messageId: 'm-index',
      threadId: 'th_index',
      receivedAt: new Date('2026-12-01T12:00:00Z').toISOString(),
    };
    const first = await intakeEmail(db, event);
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;

    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, first.conversationId));
    expect(messages[0]).toMatchObject({ externalMessageId: 'm-index' });

    let conflict: unknown;
    try {
      await createEmailIntakeMessage(db, {
        organizationId: orgId,
        conversationId: first.conversationId,
        body: 'The losing delivery.',
        externalThreadId: 'th_index',
        externalMessageId: 'm-index',
        sentAt: new Date(),
      });
    } catch (error) {
      conflict = error;
    }
    expect(isUniqueViolation(conflict)).toBe(true);
  });

  it('round-trips a signed webhook delivery end to end (C-1)', async () => {
    // The full edge path with the real emulated adapter: signed headers,
    // the Standard Webhooks key convention, parse, then persistence.
    const { createHmac } = await import('node:crypto');
    const { secretKeyBytes } = await import('@/integrations/email/intake-verify');
    const secret = 'whsec_dGhlX3NlY3JldF9ieXRlc19nb19oZXJl';
    const rawBody = JSON.stringify({
      type: 'email.received',
      created_at: '2026-12-01T11:00:00Z',
      data: {
        message_id: 'm-web-1',
        thread_id: 'th_web_1',
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: ['support@birdseed.example'],
        subject: 'Re: I was charged twice this month',
        body: 'Sent through the webhook seam.',
      },
    });
    const id = 'msg_e2e_1';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `v1,${createHmac('sha256', secretKeyBytes(secret))
      .update(`${id}.${timestamp}.${rawBody}`)
      .digest('base64')}`;

    const outcome = await intakeEmailWebhook(
      db,
      { appEnv: 'sandbox', emailIntakeWebhookSecret: secret },
      new Headers({ 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': signature }),
      rawBody,
    );
    expect(outcome).toMatchObject({ kind: 'received', organizationId: orgId, created: true });
    if (outcome.kind !== 'received') return;
    const messages = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, outcome.conversationId));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ body: 'Sent through the webhook seam.' });
  });

  it('a price question never reaches Ami — the guard hands it off (A-3, W-29, setup-shaped key)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const result = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Pricing question',
        body: 'What is your price for a team of ten?',
        messageId: 'm-a3-price',
        receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
      },
      ami,
    );
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    // The deterministic guard moved the conversation with the reason —
    // whatever the model would have done.
    const row = await getConversation(db, orgId, result.conversationId);
    expect(row?.handoffReason).toBe('contract_question');
    expect(row?.pigeonholeId).toBe(needsHumanId);

    // The model was never asked: a guard handoff skips the pipeline.
    expect(ami.lastSortText()).toBeUndefined();
    expect(ami.lastDraftText()).toBeUndefined();
  });

  it('a legal matter carries its honest reason, and the seed-shaped key is honored (A-3, W-2, seed key)', async () => {
    // The keys agent's shape: the seed calls the hole needs_a_human. The
    // guard must resolve either spelling.
    await db
      .update(pigeonhole)
      .set({ nameKey: 'needs_a_human' })
      .where(eq(pigeonhole.id, needsHumanId));

    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const result = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Security review and DPA',
        body: 'Our legal team sent a security questionnaire for signature.',
        messageId: 'm-a3-legal',
        receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
      },
      ami,
    );
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;

    const row = await getConversation(db, orgId, result.conversationId);
    expect(row?.handoffReason).toBe('legal_and_security');
    expect(row?.pigeonholeId).toBe(needsHumanId);
  });

  it('a follow-up no longer re-runs the pipeline over a person’s work (A-5)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const first = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'How do I export my catalog?',
        body: 'Is there a bulk export?',
        messageId: 'm-a5-first',
        threadId: 'th-a5',
        receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
      },
      ami,
    );
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;
    expect((await getConversation(db, orgId, first.conversationId))?.sortConfidence).toBe(95);
    const draftsBefore = await db.select().from(amiDraft);

    // A person moved the thread (a re-sort is exactly what undoes a Move —
    // W-18) and a draft sits with it. The follow-up must touch neither.
    await moveConversationState(db, {
      organizationId: orgId,
      conversationId: first.conversationId,
      pigeonholeId: needsHumanId,
      status: 'needs_you',
    });
    ami.setSorting({ pigeonholeId: holeId, confidence: 95 });

    const reply = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Re: How do I export my catalog?',
        body: 'Also, can it export to CSV?',
        messageId: 'm-a5-second',
        threadId: 'th-a5',
        receivedAt: new Date('2026-12-01T10:05:00Z').toISOString(),
      },
      ami,
    );
    expect(reply).toMatchObject({ ok: true, created: false });

    // The person's move stands and no new draft was written — the sort
    // and draft calls stayed on the first arrival.
    const row = await getConversation(db, orgId, first.conversationId);
    expect(row?.pigeonholeId).toBe(needsHumanId);
    const draftsAfter = await db.select().from(amiDraft);
    expect(draftsAfter).toHaveLength(draftsBefore.length);
  });

  it('a taken-over conversation stands Ami down on arrival (A-5, W-27)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const first = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Bulk export question',
        body: 'Can I export all conversations at once?',
        messageId: 'm-a5-takeover',
        threadId: 'th-a5-takeover',
        receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
      },
      ami,
    );
    if (!first.ok) throw new Error('intake refused a message it should accept');

    await markConversationTakenOver(db, {
      organizationId: orgId,
      conversationId: first.conversationId,
      takenById: wrenId,
      takenAt: new Date('2026-12-01T10:02:00Z'),
    });

    // Count the sorts after the take-over: the follow-up must ask the
    // model nothing.
    let sortsAfterTakeover = 0;
    const innerSort = ami.sort.bind(ami);
    ami.sort = async (request) => {
      sortsAfterTakeover += 1;
      return innerSort(request);
    };

    const followUp = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Re: Bulk export question',
        body: 'And per-conversation?',
        messageId: 'm-a5-takeover-2',
        threadId: 'th-a5-takeover',
        receivedAt: new Date('2026-12-01T10:05:00Z').toISOString(),
      },
      ami,
    );
    expect(followUp).toMatchObject({ ok: true, created: false });

    // No re-sort: the first arrival's sort still stands, and the model
    // was never asked again after the take-over.
    const row = await getConversation(db, orgId, first.conversationId);
    expect(row?.sortConfidence).toBe(95);
    expect(row?.pigeonholeId).toBe(holeId);
    expect(sortsAfterTakeover).toBe(0);
  });

  it('a reply inside its undo window is not set aside by a new draft (A-5, W-24)', async () => {
    const ami = createAmiDouble({ sorting: { pigeonholeId: holeId, confidence: 95 } });
    const first = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'How do I invite a teammate?',
        body: 'Is there a seat limit?',
        messageId: 'm-a5-undo',
        threadId: 'th-a5-undo',
        receivedAt: new Date('2026-12-01T10:00:00Z').toISOString(),
      },
      ami,
    );
    if (!first.ok) throw new Error('intake refused a message it should accept');

    // The person approved the draft; it is pending through the undo
    // window. A follow-up arriving inside the window must leave it —
    // the screen already said Sent.
    const draftRows = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, first.conversationId));
    const draft = must(draftRows[0], 'arrival draft');
    const approved = await approveDraftForSend(db, {
      organizationId: orgId,
      draftId: draft.id,
      approvedById: wrenId,
      refundApproved: false,
      now: new Date('2026-12-01T10:03:00Z'),
    });
    expect(approved).toBe('pending');

    const followUp = await intakeEmail(
      db,
      {
        from: 'Nell Abara <nell.abara@fieldnote.example>',
        to: 'support@birdseed.example',
        subject: 'Re: How do I invite a teammate?',
        body: 'And for guests?',
        messageId: 'm-a5-undo-2',
        threadId: 'th-a5-undo',
        receivedAt: new Date('2026-12-01T10:04:00Z').toISOString(),
      },
      ami,
    );
    expect(followUp).toMatchObject({ ok: true, created: false });

    const still = await db.select().from(amiDraft).where(eq(amiDraft.id, draft.id));
    expect(must(still[0], 'pending draft').status).toBe('pending_send');
  });

  it('strips reply prefixes from subjects and falls back to no subject', () => {
    expect(subjectFromEmail('Re: I was charged twice')).toBe('I was charged twice');
    expect(subjectFromEmail('FWD:  fwd:  nested')).toBe('fwd:  nested');
    expect(subjectFromEmail('Re:')).toBe('(no subject)');
    expect(subjectFromEmail('Fresh question')).toBe('Fresh question');
  });

  it('parses display names and bare addresses from the envelope sender', () => {
    expect(senderName('Nell Abara <nell@x>')).toEqual({ email: 'nell@x', name: 'Nell Abara' });
    expect(senderName('"Quoted, Inc." <q@x>')).toEqual({ email: 'q@x', name: 'Quoted, Inc.' });
    expect(senderName('bare@x')).toEqual({ email: 'bare@x', name: 'bare@x' });
  });
});
