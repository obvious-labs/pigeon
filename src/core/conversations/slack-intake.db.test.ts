/**
 * Slack intake against a real (PGlite) database, with the scripted Slack
 * connector double from PR #5: one message becomes one conversation per
 * mapped workspace, thread replies join it, redelivery changes nothing,
 * and the approved answer routes back into the same Slack thread.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

import { intakeSlackEvent, intakeSlackMessage, postReplyToSlackThread } from './slack-intake';
import { getConversationDetail } from './detail';
import { listMessages } from '@/data-access/inbox';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { createSlackDouble } from '@/emulated/slack-double';
import { getSlackChannelInfo } from '@/integrations/slack/real';
import { truncateAll } from '@/db/seed/helpers';

// The join handler probes each connected workspace's token with Slack's
// conversations.info; tests script it per test.
vi.mock('@/integrations/slack/real', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, getSlackChannelInfo: vi.fn() };
});
import { testDb } from '@/testing/testDb';
import {
  conversation,
  connector,
  customer,
  message,
  organization,
  pigeonhole,
  slackChannel,
} from '@/db/schema';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing from returning()`);
  }
  return value;
}

describe('slack intake (PGlite, Slack connector double)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  let holeId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const orgRows = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    const first = must(orgRows[0], 'organization');
    const second = must(orgRows[1], 'organization');
    orgId = first.id;
    otherOrgId = second.id;

    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: first.id, sortOrder: 0 }),
        buildPigeonhole({ organizationId: second.id, sortOrder: 0 }),
      ])
      .returning();
    holeId = must(holes[0], 'pigeonhole').id;

    await seedSlackChannel(first.id, 'C-fieldnote-studio', '#fieldnote-studio');
    await seedSlackChannel(second.id, 'C-other-shared', '#birdseed-support');
  });

  afterAll(async () => {
    await client?.close();
  });

  async function seedSlackChannel(
    organizationId: string,
    channelId: string,
    name: string,
    company = 'Fieldnote Studio',
  ) {
    const connectorRows = await db
      .insert(connector)
      .values({
        id: `cnx-${channelId.toLowerCase()}`,
        organizationId,
        kind: 'slack',
        state: 'connected',
        externalAccount: 'Bird Seed HQ',
      })
      .returning();
    const channelRows = await db
      .insert(slackChannel)
      .values({
        id: `slc-${channelId.toLowerCase()}`,
        organizationId,
        connectorId: must(connectorRows[0], 'connector').id,
        channelId,
        name,
        company,
      })
      .returning();
    return must(channelRows[0], 'slack_channel');
  }

  const firstMessage = () => ({
    channelId: 'C-fieldnote-studio',
    threadId: '1728732000.000100',
    author: 'Nell Abara',
    text: 'How do I invite a teammate to our workspace?',
    sentAt: '1728732000.000100',
  });

  it('turns a first shared-channel message into a conversation for the mapped workspace', async () => {
    const result = await intakeSlackMessage(db, firstMessage());
    if (!result.ok) {
      throw new Error('intake refused a message it should accept');
    }
    expect(result).toMatchObject({ ok: true, organizationId: orgId, created: true });

    const conversations = await db.select().from(conversation);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      organizationId: orgId,
      subject: 'How do I invite a teammate to our workspace?',
      customerId: expect.any(String),
    });

    const customers = await db.select().from(customer);
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({ name: 'Nell Abara', company: 'Fieldnote Studio' });

    const messages = await listMessages(db, orgId, result.conversationId);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      direction: 'incoming',
      channel: 'slack',
      body: 'How do I invite a teammate to our workspace?',
    });
  });

  it('threads the second message of the same thread into the same conversation', async () => {
    const first = await intakeSlackMessage(db, firstMessage());
    const second = await intakeSlackMessage(db, {
      ...firstMessage(),
      text: 'Also: does it work on mobile?',
      sentAt: '1728732100.000100',
    });
    if (!first.ok || !second.ok) {
      throw new Error('intake refused a message it should accept');
    }
    expect(second.created).toBe(false);
    expect(second.conversationId).toBe(first.ok ? first.conversationId : '');
    const messages = await listMessages(db, orgId, second.conversationId);
    expect(messages.map((m) => m.body)).toEqual([
      'How do I invite a teammate to our workspace?',
      'Also: does it work on mobile?',
    ]);
  });

  it('is idempotent when Slack redelivers the same event', async () => {
    const first = await intakeSlackMessage(db, firstMessage());
    const second = await intakeSlackMessage(db, firstMessage());
    if (!first.ok || !second.ok) {
      throw new Error('intake refused a message it should accept');
    }
    expect(second.created).toBe(false);
    expect(second.conversationId).toBe(first.ok ? first.conversationId : '');
    const messages = await listMessages(db, orgId, second.conversationId);
    expect(messages).toHaveLength(1);
  });

  it('ignores messages from channels no workspace shares', async () => {
    const result = await intakeSlackMessage(db, {
      ...firstMessage(),
      channelId: 'C-unmapped',
      author: 'Stranger',
      text: 'Anyone there?',
    });
    expect(result).toEqual({ ok: false, reason: 'unknown_channel' });
  });

  it('answers the Slack url_verification handshake without touching data', async () => {
    const outcome = await intakeSlackEvent(db, {
      type: 'url_verification',
      challenge: 'q9xT1challenge',
    });
    expect(outcome).toEqual({ action: 'challenge', challenge: 'q9xT1challenge' });
  });

  it('ignores edit subtypes so the thread keeps its original words', async () => {
    const outcome = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'How do I invite a teammate (edited)',
        ts: '1728732000.000101',
        subtype: 'message_changed',
      },
    });
    expect(outcome).toMatchObject({ action: 'ignored' });
    expect(await db.select().from(conversation)).toHaveLength(0);
  });

  it('ignores bot messages (no subtype, but bot_id) so Ami never answers itself (A-7, C-11)', async () => {
    // Ami's own Slack replies carry bot_id and NO subtype — the subtype
    // filter alone let them back in as customer messages, and Ami then
    // answered its own reply forever.
    const outcome = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'Here is a starting point for your reply.',
        ts: '1728732000.000190',
        bot_id: 'B0AMI',
      },
    });
    expect(outcome).toMatchObject({ action: 'ignored', reason: 'bot_message_B0AMI' });
    expect(await db.select().from(conversation)).toHaveLength(0);
    expect(await db.select().from(message)).toHaveLength(0);
  });

  it('persists the profile name from a real Slack event, not the raw user id', async () => {
    const outcome = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'How do I invite a teammate to our workspace?',
        ts: '1728732000.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara', display_name: 'nell' },
      },
    });
    expect(outcome).toMatchObject({ action: 'received', created: true });
    const customers = await db.select().from(customer);
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({ name: 'Nell Abara' });
  });

  it('shows the persisted profile name on the conversation, not the user id', async () => {
    const outcome = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'How do I invite a teammate to our workspace?',
        ts: '1728732000.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara' },
      },
    });
    if (outcome.action !== 'received') {
      throw new Error('intake refused an event it should accept');
    }
    const detail = await getConversationDetail(db, orgId, outcome.conversationId);
    expect(detail?.customer.name).toBe('Nell Abara');
  });

  it('heals a customer stored under its raw user id when a later event carries the profile', async () => {
    // Before this fix, intake stored the bare id; a stored row looks like this.
    const legacy = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'How do I invite a teammate to our workspace?',
        ts: '1728732000.000100',
        user: 'U-nellabara',
      },
    });
    expect(legacy).toMatchObject({ action: 'received' });
    expect((await db.select().from(customer)).map((row) => row.name)).toEqual(['U-nellabara']);

    // The next message in the thread carries the profile; the stored name heals.
    await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'Also: does it work on mobile?',
        ts: '1728732100.000100',
        thread_ts: '1728732000.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara' },
      },
    });
    const customers = await db.select().from(customer);
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({ name: 'Nell Abara' });

    // A later thread from the same person reuses the healed customer.
    await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'One more thing: billing?',
        ts: '1728732200.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara' },
      },
    });
    expect(await db.select().from(customer)).toHaveLength(1);
  });

  it('merges a legacy raw-id residue row into the resolved identity instead of colliding', async () => {
    // Pre-fix residue: the legacy row stored under the bare user id already
    // owns a thread, while a later fresh intake created the resolved
    // identity (same workspace, same profile email).
    await db.insert(customer).values(
      buildCustomer({
        id: 'cus-legacy-raw',
        organizationId: orgId,
        name: 'U-nellabara',
        email: null,
      }),
    );
    await db.insert(customer).values(
      buildCustomer({
        id: 'cus-resolved',
        organizationId: orgId,
        name: 'Nell Abara',
        email: 'nell@fieldnote.test',
      }),
    );
    await db.insert(conversation).values(
      buildConversation({
        id: 'conv-legacy',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: 'cus-legacy-raw',
        subject: 'How do I invite a teammate to our workspace?',
      }),
    );
    await db.insert(message).values(
      buildMessage({
        organizationId: orgId,
        conversationId: 'conv-legacy',
        channel: 'slack',
        direction: 'incoming',
        body: 'How do I invite a teammate to our workspace?',
        externalThreadId: '1728732000.000100',
        externalChannelId: 'C-fieldnote-studio',
        createdAt: new Date(1728732000000),
      }),
    );

    // A later event carries the profile the legacy row lacks. Its email
    // already belongs to the resolved identity: intake must merge the two
    // rows into one customer, not collide with customer_org_email_unique.
    const outcome = await intakeSlackEvent(db, {
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'Also: does it work on mobile?',
        ts: '1728732100.000100',
        thread_ts: '1728732000.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara', email: 'nell@fieldnote.test' },
      },
    });
    expect(outcome).toMatchObject({ action: 'received' });

    // One customer remains: the resolved identity, healed.
    const customers = await db.select().from(customer);
    expect(customers.map((row) => row.id)).toEqual(['cus-resolved']);
    expect(customers[0]).toMatchObject({ name: 'Nell Abara', email: 'nell@fieldnote.test' });

    // The legacy row's conversation history survives, now on the survivor.
    const msgs = await listMessages(db, orgId, 'conv-legacy');
    expect(msgs.map((m) => m.body)).toEqual([
      'How do I invite a teammate to our workspace?',
      'Also: does it work on mobile?',
    ]);
  });

  it('dedupes a re-delivered event on its envelope event_id (OD10-04)', async () => {
    const delivery = {
      type: 'event_callback',
      event_id: 'Ev_delivery_001',
      event: {
        type: 'message',
        channel: 'C-fieldnote-studio',
        text: 'How do I invite a teammate to our workspace?',
        ts: '1728732000.000100',
        user: 'U-nellabara',
        user_profile: { real_name: 'Nell Abara' },
      },
    } as const;

    const first = await intakeSlackEvent(db, delivery);
    expect(first).toMatchObject({ action: 'received', created: true });

    // Slack delivers at least once: the same event id, even with a changed
    // body, is the same delivery — the storage's unique intake-identity
    // index refuses a second row, and intake answers the original.
    const replay = await intakeSlackEvent(db, {
      ...delivery,
      event: { ...delivery.event, text: 'How do I invite a teammate to our workspace? (edited)' },
    });
    expect(replay).toMatchObject({ action: 'received', created: false });
    const msgs = await db.select().from(message).where(eq(message.channel, 'slack'));
    expect(msgs).toHaveLength(1);
    expect(must(msgs[0], 'intake message')).toMatchObject({
      externalMessageId: 'Ev_delivery_001',
    });
    const conversations = await db.select().from(conversation);
    expect(conversations).toHaveLength(1);
    expect(must(conversations[0], 'intake conversation').subject).not.toContain('(edited)');
  });

  describe('thread-reply routing', () => {
    it('posts the answer back into the same Slack thread and stores it as Ami', async () => {
      const intake = await intakeSlackMessage(db, firstMessage());
      if (!intake.ok) {
        throw new Error('intake refused a message it should accept');
      }
      const slack = createSlackDouble();
      const sent = await postReplyToSlackThread(db, slack, {
        organizationId: orgId,
        conversationId: intake.conversationId,
        text: 'Open Settings → Team and pick Invite.',
      });
      if (!sent.ok) {
        throw new Error(`reply routing failed: ${sent.reason}`);
      }
      expect(slack.outbox).toEqual([
        {
          channelId: 'C-fieldnote-studio',
          threadId: '1728732000.000100',
          text: 'Open Settings → Team and pick Invite.',
          postedAt: sent.postedAt,
        },
      ]);
      const messages = await listMessages(db, orgId, intake.conversationId);
      expect(messages[messages.length - 1]).toMatchObject({
        direction: 'outgoing',
        sentByType: 'ami',
        body: 'Open Settings → Team and pick Invite.',
      });
    });

    it('never routes another workspace’s conversation', async () => {
      const intake = await intakeSlackMessage(db, firstMessage());
      if (!intake.ok) {
        throw new Error('intake refused a message it should accept');
      }
      const sent = await postReplyToSlackThread(db, createSlackDouble(), {
        organizationId: otherOrgId,
        conversationId: intake.conversationId,
        text: 'wrong workspace',
      });
      expect(sent).toEqual({ ok: false, reason: 'not_found' });
    });

    it('refuses to route replies for conversations that did not arrive through Slack', async () => {
      const customerRows = await db
        .insert(customer)
        .values({ id: 'cus-email', organizationId: orgId, name: 'Mail Customer' })
        .returning();
      await db.insert(conversation).values({
        id: 'conv-email',
        organizationId: orgId,
        pigeonholeId: holeId,
        customerId: must(customerRows[0], 'customer').id,
        subject: 'An email conversation',
        status: 'needs_you',
      });
      const sent = await postReplyToSlackThread(db, createSlackDouble(), {
        organizationId: orgId,
        conversationId: 'conv-email',
        text: 'reply',
      });
      expect(sent).toEqual({ ok: false, reason: 'not_a_slack_conversation' });
    });
  });
});

/**
 * Sa6qoabJ: the second way the map fills. Slack's conversations.info is
 * scripted per test; the workspace whose token can see the joined channel
 * is the one that claims it.
 */
describe('member_joined_channel: the map fills after the connect (Sa6qoabJ)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let otherOrgId: string;
  const JOIN_CHANNEL = 'C-joined-later';

  const joinPayload = () => ({
    type: 'event_callback',
    event: {
      type: 'member_joined_channel',
      channel: JOIN_CHANNEL,
      channel_type: 'C',
      user: 'U123PEOPLE',
    },
  });

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    vi.mocked(getSlackChannelInfo).mockReset();
    const orgRows = await db
      .insert(organization)
      .values([buildOrganization(), buildOrganization()])
      .returning();
    orgId = must(orgRows[0], 'organization').id;
    otherOrgId = must(orgRows[1], 'organization').id;

    for (const id of [orgId, otherOrgId]) {
      await db.insert(pigeonhole).values(buildPigeonhole({ organizationId: id, sortOrder: 0 }));
    }

    // Two connected Slack workspaces, each with a token; neither has the
    // joined channel in its map yet.
    await db.insert(connector).values([
      {
        id: 'cnx-join-first',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: 'xoxb-first-workspace',
      },
      {
        id: 'cnx-join-second',
        organizationId: otherOrgId,
        kind: 'slack',
        state: 'connected',
        accessToken: 'xoxb-second-workspace',
      },
    ]);
  });

  afterAll(async () => {
    await client?.close();
  });

  it('maps the joined channel for the workspace whose token can see it, then routes its first message end to end', async () => {
    // The join handler probes each connected workspace's token in whatever
    // order the connector table yields; script Slack's answer by token so
    // the test does not depend on that order.
    vi.mocked(getSlackChannelInfo).mockImplementation(async ({ botToken }) =>
      botToken === 'xoxb-second-workspace'
        ? { ok: true, name: 'joined-later' }
        : { ok: false, reason: 'channel_not_found' },
    );

    const outcome = await intakeSlackEvent(db, joinPayload());
    expect(outcome).toMatchObject({ action: 'ignored', reason: 'join_mapped' });

    const mapped = await db.select().from(slackChannel);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]).toMatchObject({
      organizationId: otherOrgId,
      channelId: JOIN_CHANNEL,
      name: 'joined-later',
    });

    // The first customer message in the newly mapped channel lands end to
    // end: one conversation for the claiming workspace, one message row.
    const result = await intakeSlackMessage(db, {
      channelId: JOIN_CHANNEL,
      threadId: '1728732000.000100',
      author: 'Nell Abara',
      text: 'How do I invite a teammate to our workspace?',
      sentAt: '1728732000.000100',
    });
    expect(result).toMatchObject({ ok: true, organizationId: otherOrgId, created: true });
    const conversations = await db.select().from(conversation);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ organizationId: otherOrgId });
  });

  it('dedupes a channel already in the map without calling Slack', async () => {
    const connectorRows = await db
      .select()
      .from(connector)
      .where(eq(connector.organizationId, orgId));
    await db.insert(slackChannel).values({
      id: 'slc-joined-later',
      organizationId: orgId,
      connectorId: must(connectorRows[0], 'connector').id,
      channelId: JOIN_CHANNEL,
      name: 'joined-later',
    });

    const outcome = await intakeSlackEvent(db, joinPayload());
    expect(outcome).toMatchObject({ action: 'ignored', reason: 'join_already_mapped' });
    expect(vi.mocked(getSlackChannelInfo)).not.toHaveBeenCalled();
  });

  it('leaves a channel no connected workspace can see unmapped: intake still answers unknown_channel', async () => {
    vi.mocked(getSlackChannelInfo).mockResolvedValue({
      ok: false,
      reason: 'channel_not_found',
    });

    const outcome = await intakeSlackEvent(db, joinPayload());
    expect(outcome).toMatchObject({ action: 'ignored', reason: 'join_unclaimed' });
    expect(await db.select().from(slackChannel)).toHaveLength(0);

    // The old refusal stands for channels in no connected workspace —
    // routing is a lookup, never a guess.
    const result = await intakeSlackMessage(db, {
      channelId: JOIN_CHANNEL,
      threadId: '1728732000.000100',
      author: 'Nell Abara',
      text: 'Anyone there?',
      sentAt: '1728732000.000100',
    });
    expect(result).toEqual({ ok: false, reason: 'unknown_channel' });
  });
});
