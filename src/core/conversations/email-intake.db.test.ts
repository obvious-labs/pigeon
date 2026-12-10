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
import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { conversation, connector, customer, message, organization, pigeonhole } from '@/db/schema';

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
      .values(buildOrganization({ supportAddress: 'support@birdseed.example' }))
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    await db.insert(pigeonhole).values(buildPigeonhole({ organizationId: orgId, sortOrder: 0 }));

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
