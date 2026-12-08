import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  autoJoinFlock,
  checkFlockLandings,
  dismissHunchForever,
  landFlock,
  linkIssue,
  makeFlockFromHunch,
  raiseHunch,
  setReturnFlight,
} from './service';
import {
  createFlock,
  getReturnFlight,
  listFlockMembers,
  listOpenHunches,
  listReturnFlightEvents,
  updateFlockIssueStatus,
} from '@/data-access/flocks';
import { createEmailDouble } from '@/test-support/email-double';
import { createGithubDouble } from '@/test-support/github-double';
import { createSlackDouble } from '@/test-support/slack-double';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import { conversation, customer, message, organization, pigeonhole, user } from '@/db/schema';
import type { FlockDeliveryConnectors } from './service';

/** Customer emails must be unique per organization; each seed gets its own. */
let seedCounter = 0;

/** One conversation with one incoming message, on the given channel. */
async function seedConversation(
  t: TestDb,
  input: {
    organizationId: string;
    pigeonholeId: string;
    customerName: string;
    customerEmail: string | null;
    channel: string;
    body: string;
    externalThreadId?: string;
  },
): Promise<string> {
  const customerRow = await t.db
    .insert(customer)
    .values(
      buildCustomer({
        organizationId: input.organizationId,
        name: input.customerName,
        email: input.customerEmail,
      }),
    )
    .returning();
  const conversationRow = await t.db
    .insert(conversation)
    .values(
      buildConversation({
        organizationId: input.organizationId,
        pigeonholeId: input.pigeonholeId,
        customerId: customerRow[0]!.id,
        subject: input.body.slice(0, 60),
      }),
    )
    .returning();
  await t.db
    .insert(message)
    .values(
      buildMessage({
        organizationId: input.organizationId,
        conversationId: conversationRow[0]!.id,
        direction: 'incoming',
        channel: input.channel,
        body: input.body,
        externalThreadId: input.externalThreadId ?? null,
      }),
    );
  return conversationRow[0]!.id;
}

describe('flocks domain (K-2, K-3, K-5..K-11)', () => {
  let t: TestDb;
  let orgId: string;
  let holeId: string;
  let userId: string;

  beforeAll(async () => {
    t = await testDb();
    const org = await t.db.insert(organization).values(buildOrganization()).returning();
    orgId = org[0]!.id;
    const hole = await t.db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: orgId }))
      .returning();
    holeId = hole[0]!.id;
    const actor = await t.db
      .insert(user)
      .values(buildUser())
      .returning();
    userId = actor[0]!.id;
  });

  afterAll(async () => {
    await t.client.close();
  });

  it('raises a hunch only at three different customers (K-3)', async () => {
    const below = await raiseHunch(t.db, {
      organizationId: orgId,
      messageTexts: ['paste is broken', 'paste is broken'],
      distinctCustomers: 2,
    });
    expect(below.raised).toBe(false);

    const at = await raiseHunch(t.db, {
      organizationId: orgId,
      messageTexts: ['paste is broken', 'pasting is broken', 'paste broken again'],
      distinctCustomers: 3,
    });
    expect(at.raised).toBe(true);
  });

  it('dismisses a hunch once and never raises it again (K-2)', async () => {
    const raised = await raiseHunch(t.db, {
      organizationId: orgId,
      messageTexts: ['export to CSV fails on Safari', 'CSV export fails', 'export fails in Safari'],
      distinctCustomers: 3,
    });
    expect(raised.raised).toBe(true);

    const open = await listOpenHunches(t.db, orgId);
    const hunch = open.find((candidate) => candidate.fingerprint === raised.fingerprint);
    expect(hunch).toBeTruthy();

    const dismissed = await dismissHunchForever(t.db, {
      organizationId: orgId,
      hunchId: hunch!.id,
    });
    expect(dismissed.ok).toBe(true);

    // The dismissed hunch never appears open again, so Ami cannot raise
    // it a second time: the open list is the raise gate.
    const after = await listOpenHunches(t.db, orgId);
    expect(after.find((candidate) => candidate.id === hunch!.id)).toBeUndefined();
  });

  it('auto-joins a matching message once per person (K-5)', async () => {
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Image paste is broken',
      fingerprint: 'paste images',
    });

    const first = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: "can't paste images in the new editor",
    });
    const joined = await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: first,
      messageText: "can't paste images in the new editor",
    });
    expect(joined?.flockId).toBe(flock.id);

    // A second message from the same person does not count twice.
    const joinedAgain = await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: first,
      messageText: 'still broken, pasting an image does nothing',
    });
    expect(joinedAgain).toBeUndefined();

    // A different person with the same problem joins.
    const second = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Viktor Reyes',
      customerEmail: 'viktor@tidewater.example',
      channel: 'gmail',
      body: "can't paste images",
    });
    const joinedSecond = await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: second,
      messageText: "can't paste images",
    });
    expect(joinedSecond?.flockId).toBe(flock.id);

    // A message about something else joins nothing.
    const third = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Priya Natarajan',
      customerEmail: 'priya@harborlight.example',
      channel: 'gmail',
      body: 'Dark mode, please',
    });
    const joinedThird = await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: third,
      messageText: 'Dark mode, please',
    });
    expect(joinedThird).toBeUndefined();
  });

  it('refuses an issue number GitHub does not know (K-6)', async () => {
    const github = createGithubDouble();
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Dark mode, please',
    });
    const refused = await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 999,
      linkedById: userId,
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.reason).toContain('No issue has that number');
    }
  });

  it('links a real issue and arms Return flight with a log line (K-6, K-7)', async () => {
    const github = createGithubDouble();
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Dark mode, please',
    });
    const linked = await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    expect(linked.ok).toBe(true);

    const flight = await getReturnFlight(t.db, orgId, flock.id);
    expect(flight?.armed).toBe(true);
    const log = await listReturnFlightEvents(t.db, orgId, flight!.id);
    expect(log.some((event) => event.event === 'armed')).toBe(true);
  });

  it('lands a flock and sends one personal note per person, nobody twice (K-9)', async () => {
    const email = createEmailDouble();
    const slack = createSlackDouble();
    const connectors: FlockDeliveryConnectors = { email, slack };
    const github = createGithubDouble();

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Dark mode, please',
      fingerprint: 'dark mode please',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    const nell = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'Dark mode, please, my eyes hurt',
    });
    const viktor = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Viktor Reyes',
      customerEmail: null,
      channel: 'slack',
      body: 'dark mode please',
      externalThreadId: 'T1.thread1',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'Dark mode, please, my eyes hurt',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'dark mode please',
    });

    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.told).toBe(2);
      expect(result.failed).toBe(0);
    }
    // One email per email person, one Slack reply per Slack person.
    expect(email.outbox).toHaveLength(1);
    expect(email.outbox[0]!.to).toContain('nell+');
    expect(slack.outbox).toHaveLength(1);
    expect(slack.outbox[0]!.threadId).toBe('T1.thread1');

    // Landing again changes nothing: nobody is told twice.
    const again = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(again.ok).toBe(false);
    expect(email.outbox).toHaveLength(1);
    expect(slack.outbox).toHaveLength(1);
  });

  it('lands silently when Return flight is switched off (K-10)', async () => {
    const email = createEmailDouble();
    const connectors: FlockDeliveryConnectors = { email };
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Export stalls on big workspaces',
    });
    const nell = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'export stalls on big workspaces',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'export stalls on big workspaces',
    });
    await setReturnFlight(t.db, {
      organizationId: orgId,
      flockId: flock.id,
      armed: false,
      actorUserId: userId,
    });

    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.told).toBe(0);
    }
    expect(email.outbox).toHaveLength(0);
  });

  it('counts partial deliveries when a channel has no connector (K-11)', async () => {
    const email = createEmailDouble();
    const connectors: FlockDeliveryConnectors = { email }; // no Slack connector
    const github = createGithubDouble();
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Webhooks retry forever',
      fingerprint: 'webhooks retry forever',
    });
    // A Return flight exists only once an issue is linked; link one so the
    // flock has something to deliver through.
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    const nell = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'webhooks retry forever',
    });
    const viktor = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Viktor Reyes',
      customerEmail: null,
      channel: 'slack',
      body: 'webhooks retry forever',
      externalThreadId: 'T1.thread2',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'webhooks retry forever',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'webhooks retry forever',
    });

    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.told).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.notes.find((note) => !note.delivered)?.reason).toBeTruthy();
    }
    expect(email.outbox).toHaveLength(1);
  });

  it('the landing check lands every shipped flock and counts its notes (K-9)', async () => {
    const email = createEmailDouble();
    const connectors: FlockDeliveryConnectors = { email };
    const github = createGithubDouble();

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Avatar uploads fail',
      fingerprint: 'avatar uploads fail',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    const nell = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'avatar uploads fail',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'avatar uploads fail',
    });

    // The checker's lever: the linked issue's fix is marked shipped, then
    // the landing check runs. It lands the flock and sends the notes.
    await updateFlockIssueStatus(t.db, {
      organizationId: orgId,
      flockId: flock.id,
      issueStatus: 'shipped',
    });
    const check = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(check.landed).toContain(flock.id);
    expect(check.notes).toBe(1);
    expect(check.failed).toBe(0);
    expect(email.outbox).toHaveLength(1);

    // A second run lands nothing again: idempotent.
    const second = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(second.landed).not.toContain(flock.id);
    expect(email.outbox).toHaveLength(1);
  });

  it('makes a flock from a hunch with its members (K-2)', async () => {
    const first = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Ada Lin',
      customerEmail: 'ada@lumen.example',
      channel: 'gmail',
      body: 'keyboard shortcuts do nothing',
    });
    const raised = await raiseHunch(t.db, {
      organizationId: orgId,
      messageTexts: ['keyboard shortcuts do nothing', 'shortcuts stopped working', 'my shortcuts do nothing'],
      distinctCustomers: 3,
      conversationIds: [first],
    });
    expect(raised.raised).toBe(true);

    const made = await makeFlockFromHunch(t.db, {
      organizationId: orgId,
      hunchId: raised.hunchId!,
    });
    expect(made.ok).toBe(true);
    if (made.ok) {
      // The title is the sample conversation's own subject.
      expect(made.title).toBe('keyboard shortcuts do nothing');
      expect(made.people).toBe(1);
      const flockMembers = await listFlockMembers(t.db, orgId, made.flockId);
      expect(flockMembers).toHaveLength(1);
      expect(flockMembers[0]!.customerName).toBe('Ada Lin');
    }
  });
});
