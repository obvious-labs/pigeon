import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import {
  autoJoinFlock,
  checkFlockLandings,
  clusterHunches,
  commentOnLandedIssue,
  dismissHunchForever,
  firstRenderableHunch,
  hunchSampleIsAllKnownIdentities,
  landFlock,
  linkIssue,
  makeFlockFromHunch,
  raiseHunch,
  retryMissedReturnFlightNotes,
  sendFlockUpdate,
  setReturnFlight,
} from './service';
import { hunchHasWrittenEvidenceForFingerprint } from './hunches';
import { hunchBannerLine, unreachableRepoWords } from './copy';
import type { GithubConnector } from '@/integrations/github/types';
import { fingerprintFromText } from './fingerprint';
import {
  createFlock,
  getFlockIssue,
  getReturnFlight,
  listFlockMembers,
  listOpenHunches,
  listReturnFlightEvents,
  listReturnFlightNotes,
  listUndeliveredReturnFlightNotes,
  updateFlockIssueStatus,
} from '@/data-access/flocks';
import { listMessages } from '@/data-access/inbox';
import { createGmailDouble } from '@/emulated/gmail-double';
import { createGithubDouble, type GithubRepoFixture } from '@/emulated/github-double';
import { createSlackDouble } from '@/emulated/slack-double';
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
    externalChannelId?: string;
    /** Reuse an existing customer so several conversations belong to one person. */
    customerId?: string;
  },
): Promise<string> {
  let customerId = input.customerId;
  if (!customerId) {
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
    customerId = customerRow[0]!.id;
  }
  const conversationRow = await t.db
    .insert(conversation)
    .values(
      buildConversation({
        organizationId: input.organizationId,
        pigeonholeId: input.pigeonholeId,
        customerId,
        subject: input.body.slice(0, 60),
      }),
    )
    .returning();
  await t.db.insert(message).values(
    buildMessage({
      organizationId: input.organizationId,
      conversationId: conversationRow[0]!.id,
      direction: 'incoming',
      channel: input.channel,
      body: input.body,
      externalThreadId: input.externalThreadId ?? null,
      externalChannelId: input.externalChannelId ?? null,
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
    const actor = await t.db.insert(user).values(buildUser()).returning();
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
      channel: 'gmail',
    });
    expect(joined?.flockId).toBe(flock.id);

    // A second message from the same person does not count twice.
    const joinedAgain = await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: first,
      messageText: 'still broken, pasting an image does nothing',
      channel: 'gmail',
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
      channel: 'gmail',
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
      channel: 'gmail',
    });
    expect(joinedThird).toBeUndefined();
  });

  it('adds one member when one customer sends three messages on a live hunch (K-5)', async () => {
    // A dedicated organization: the live hunch needs a clean 24-hour
    // message window, and this file's other tests share the default org.
    const org = await t.db.insert(organization).values(buildOrganization()).returning();
    const myOrgId = org[0]!.id;
    const hole = await t.db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: myOrgId }))
      .returning();
    const myHoleId = hole[0]!.id;

    // Three different customers describe the same problem: the clustering
    // step raises the live hunch and "Make it a flock" builds from it.
    for (const name of ['Hana Ito', 'Marco Diaz', 'Selin Aksoy']) {
      await seedConversation(t, {
        organizationId: myOrgId,
        pigeonholeId: myHoleId,
        customerName: name,
        customerEmail: `k5-${name.split(' ')[0]!.toLowerCase()}-${++seedCounter}@walkthrough.example`,
        channel: 'gmail',
        body: 'the mobile app crashes on launch',
      });
    }
    const clustered = await clusterHunches(t.db, { organizationId: myOrgId });
    expect(clustered.raised).toBe(true);
    const open = await listOpenHunches(t.db, myOrgId);
    const hunch = open.find((candidate) => candidate.fingerprint === clustered.fingerprints[0]);
    expect(hunch).toBeTruthy();
    const made = await makeFlockFromHunch(t.db, {
      organizationId: myOrgId,
      hunchId: hunch!.id,
    });
    expect(made.ok).toBe(true);
    if (!made.ok) {
      return;
    }

    // Nell writes in, her words match the flock's fingerprint, and she
    // joins: the three sample members plus Nell.
    const nell = await seedConversation(t, {
      organizationId: myOrgId,
      pigeonholeId: myHoleId,
      customerName: 'Nell Abara',
      customerEmail: `k5-nell-${++seedCounter}@walkthrough.example`,
      channel: 'gmail',
      body: 'the mobile app crashes on launch for me',
    });
    const joined = await autoJoinFlock(t.db, {
      organizationId: myOrgId,
      conversationId: nell,
      messageText: 'the mobile app crashes on launch for me',
      channel: 'gmail',
    });
    expect(joined?.flockId).toBe(made.flockId);
    const afterFirst = await listFlockMembers(t.db, myOrgId, made.flockId);
    expect(afterFirst).toHaveLength(4);

    // Her 2nd and 3rd messages arrive in new conversations (new email
    // threads): the same person, so the flock count must not move.
    const nellRow = await t.db
      .select()
      .from(conversation)
      .where(eq(conversation.id, nell))
      .limit(1);
    const nellCustomerId = nellRow[0]!.customerId;
    for (const text of [
      'the mobile app crashes on launch every time',
      'the mobile app crashes on launch again',
    ]) {
      const next = await seedConversation(t, {
        organizationId: myOrgId,
        pigeonholeId: myHoleId,
        customerName: 'Nell Abara',
        customerEmail: null,
        channel: 'gmail',
        body: text,
        customerId: nellCustomerId,
      });
      await autoJoinFlock(t.db, {
        organizationId: myOrgId,
        conversationId: next,
        messageText: text,
        channel: 'gmail',
      });
    }
    const afterThird = await listFlockMembers(t.db, myOrgId, made.flockId);
    expect(afterThird).toHaveLength(4);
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

  /**
   * GH-1 (todo_OYwI6hF9): the two refusals are different sentences. The
   * real adapter sets repoUnreachable only when its repo probe 404'd, so
   * a connector stub carrying the flag gets the unreachable copy and one
   * without it keeps the K-6 copy — never guessed from the reason text.
   */
  function githubStub(
    getIssue: Promise<{ ok: false; reason: string; status?: number; repoUnreachable?: boolean }>,
  ): GithubConnector {
    return { getIssue: () => getIssue } as unknown as GithubConnector;
  }

  it('names the unreachable repository when the repo probe 404s (GH-1)', async () => {
    const github = githubStub(
      Promise.resolve({
        ok: false,
        reason: 'Not Found',
        status: 404,
        repoUnreachable: true,
      }),
    );
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Login loop on mobile',
    });
    const refused = await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    expect(refused).toEqual({
      ok: false,
      reason: unreachableRepoWords('birdseed/app'),
    });
  });

  it('keeps the number copy when the repository is reachable and only the number is wrong (GH-1)', async () => {
    const github = githubStub(Promise.resolve({ ok: false, reason: 'Not Found', status: 404 }));
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Login loop on mobile',
    });
    const refused = await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'imanipigeon/pigeon-empty-test',
      issueNumber: 999,
      linkedById: userId,
    });
    expect(refused).toEqual({
      ok: false,
      reason: 'No issue has that number. Check it in GitHub, like #212.',
    });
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
    const gmail = createGmailDouble();
    const slack = createSlackDouble();
    const connectors: FlockDeliveryConnectors = { gmail, slack };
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
      externalChannelId: 'C-flocks',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'Dark mode, please, my eyes hurt',
      channel: 'gmail',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'dark mode please',
      channel: 'gmail',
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
    expect(gmail.outbox).toHaveLength(1);
    expect(gmail.outbox[0]!.to).toContain('nell+');
    expect(slack.outbox).toHaveLength(1);
    expect(slack.outbox[0]!.threadId).toBe('T1.thread1');

    // Landing again changes nothing: nobody is told twice.
    const again = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(again.ok).toBe(false);
    expect(gmail.outbox).toHaveLength(1);
    expect(slack.outbox).toHaveLength(1);
  });

  it('lands silently when Return flight is switched off (K-10)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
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
      channel: 'gmail',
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
    expect(gmail.outbox).toHaveLength(0);
  });

  it('counts partial deliveries when a channel has no connector (K-11)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail }; // no Slack connector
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
      externalChannelId: 'C-flocks',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'webhooks retry forever',
      channel: 'gmail',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'webhooks retry forever',
      channel: 'gmail',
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
    expect(gmail.outbox).toHaveLength(1);
  });

  it('records a named failure per note and retries when the provider is down (K-11 fault path)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail }; // no Slack connector
    const github = createGithubDouble();
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Safari exports are blank',
      fingerprint: 'safari exports are blank',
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
      body: 'safari exports are blank',
    });
    const viktor = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Viktor Reyes',
      customerEmail: null,
      channel: 'slack',
      body: 'safari exports are blank',
      externalThreadId: 'T1.thread4',
      externalChannelId: 'C-flocks',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'safari exports are blank',
      channel: 'gmail',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'safari exports are blank',
      channel: 'gmail',
    });

    // The checker's lever (decision 0010): the email provider is down.
    gmail.switches.failWith('down');

    // A thrown fault is not a crash: the landing completes, every person
    // gets a ledger row, and the failures are named.
    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.told).toBe(0);
    expect(result.failed).toBe(2);
    expect(result.notes.find((note) => note.conversationId === nell)?.reason).toContain(
      'not responding',
    );
    expect(result.notes.find((note) => note.conversationId === viktor)?.reason).toBeTruthy();

    const flight = await getReturnFlight(t.db, orgId, flock.id);
    expect(flight?.outcome).toBe('partial');
    expect(flight?.failedCount).toBe(2);
    const notes = await listReturnFlightNotes(t.db, orgId, flight!.id);
    expect(notes).toHaveLength(2);
    expect(notes.every((note) => !note.delivered)).toBe(true);
    expect(notes.find((note) => note.conversationId === nell)?.failureReason).toContain(
      'not responding',
    );
    const missed = await listUndeliveredReturnFlightNotes(t.db, orgId, flight!.id);
    expect(missed).toHaveLength(2);

    // The provider comes back: the retry re-lands the failed notes only.
    gmail.switches.reset();
    const retry = await retryMissedReturnFlightNotes(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.sent).toBe(1); // Nell, on the recovered email provider
      expect(retry.failed).toBe(1); // Viktor, still no Slack connector
    }
    expect(gmail.outbox).toHaveLength(1);
    const afterRetry = await getReturnFlight(t.db, orgId, flock.id);
    expect(afterRetry?.outcome).toBe('partial');
    expect(afterRetry?.failedCount).toBe(1);

    // Viktor's channel connects: the last missed note goes out and the
    // flock's outcome becomes the fully-landed one.
    const slack = createSlackDouble();
    const retryConnectors: FlockDeliveryConnectors = { gmail, slack };
    const final = await retryMissedReturnFlightNotes(t.db, retryConnectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(final.ok).toBe(true);
    if (final.ok) {
      expect(final.sent).toBe(1);
      expect(final.failed).toBe(0);
    }
    expect(slack.outbox).toHaveLength(1);
    expect(slack.outbox[0]!.threadId).toBe('T1.thread4');
    const afterFinal = await getReturnFlight(t.db, orgId, flock.id);
    expect(afterFinal?.outcome).toBe('flock_landed');
    expect(afterFinal?.failedCount).toBe(0);
    const told = await listReturnFlightNotes(t.db, orgId, flight!.id);
    expect(told.filter((note) => note.delivered)).toHaveLength(2);
  });

  it('the landing check lands every shipped flock and counts its notes (K-9)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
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
      channel: 'gmail',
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
    expect(gmail.outbox).toHaveLength(1);

    // A second run lands nothing again: idempotent.
    const second = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(second.landed).not.toContain(flock.id);
    expect(gmail.outbox).toHaveLength(1);
  });

  it('comments on the linked issue exactly once when the flock lands (W-56a, D-3)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
    const github = createGithubDouble();

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Search ignores quotes',
      fingerprint: 'search ignores quotes',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    const ann = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Ann Okafor',
      customerEmail: `ann+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'search ignores quotes',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: ann,
      messageText: 'search ignores quotes',
      channel: 'gmail',
    });

    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
      github,
    });
    expect(result.ok).toBe(true);
    expect(github.comments).toHaveLength(1);
    expect(github.comments[0]).toMatchObject({
      repo: 'birdseed/app',
      issueNumber: 212,
    });

    // The ledger records the attempt and the send, once each.
    const flight = await getReturnFlight(t.db, orgId, flock.id);
    const log = await listReturnFlightEvents(t.db, orgId, flight!.id);
    expect(log.filter((event) => event.event === 'landing_comment')).toHaveLength(1);
    expect(log.filter((event) => event.event === 'landing_comment_sent')).toHaveLength(1);

    // A retried landing is refused and sends nothing again.
    const again = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
      github,
    });
    expect(again.ok).toBe(false);
    expect(github.comments).toHaveLength(1);
  });

  it('a faulted comment is a ledger line, and the cold retry sends nothing twice (D-3)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
    const github = createGithubDouble();

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Tag colors reset',
      fingerprint: 'tag colors reset',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 212,
      linkedById: userId,
    });
    const ros = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Rosa Vidal',
      customerEmail: `rosa+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'tag colors reset',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: ros,
      messageText: 'tag colors reset',
      channel: 'gmail',
    });

    // The comment is refused: the landing still succeeds and the ledger
    // carries the named partial case instead of a crash (K-11).
    github.switches.failWith('down');
    const result = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
      github,
    });
    expect(result.ok).toBe(true);
    expect(gmail.outbox).toHaveLength(1);
    expect(github.comments).toHaveLength(0);
    const flight = await getReturnFlight(t.db, orgId, flock.id);
    const log = await listReturnFlightEvents(t.db, orgId, flight!.id);
    expect(
      log.filter(
        (event) => event.event === 'landing_comment' && event.detail?.includes('not responding'),
      ),
    ).toHaveLength(1);

    // The fault clears; the cold retry sends the comment exactly once.
    github.switches.reset();
    const retried = await commentOnLandedIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      people: 1,
    });
    expect(retried.commented).toBe(true);
    expect(github.comments).toHaveLength(1);

    // A further retry finds the sent row and sends nothing.
    const onceMore = await commentOnLandedIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      people: 1,
    });
    expect(onceMore.commented).toBe(false);
    expect(github.comments).toHaveLength(1);
  });

  it('lands a flock when its linked pull request merges, and not before (D-2)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
    // The fixture models the one association the landing trigger asks
    // about: the pull request GitHub ties to the linked issue.
    const repoFixture: GithubRepoFixture = {
      repo: 'birdseed/app',
      issues: [
        {
          repo: 'birdseed/app',
          number: 244,
          title: 'Export fails on Safari',
          state: 'open',
          url: 'https://github.com/birdseed/app/issues/244',
        },
      ],
      pullRequests: [
        {
          repo: 'birdseed/app',
          number: 251,
          title: 'Fix the Safari export',
          state: 'open',
          url: 'https://github.com/birdseed/app/pull/251',
          forIssueNumber: 244,
        },
      ],
    };
    const github = createGithubDouble({ repos: [repoFixture] });

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Export fails on Safari',
      fingerprint: 'export fails on safari',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: flock.id,
      repo: 'birdseed/app',
      issueNumber: 244,
      linkedById: userId,
    });
    const ivy = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Ivy Chen',
      customerEmail: `ivy+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'export fails on safari',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: ivy,
      messageText: 'export fails on safari',
      channel: 'gmail',
    });

    // The pull request is open: nothing lands and nothing comments.
    const before = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(before.landed).not.toContain(flock.id);
    expect(github.comments).toHaveLength(0);

    // A faulted read waits for the next sweep instead of crashing it.
    github.switches.failWith('down');
    const faulted = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(faulted.landed).not.toContain(flock.id);
    github.switches.reset();

    // The pull request merges: the flock lands, the issue hears about it
    // exactly once, and the stored status records what the merge wrote.
    repoFixture.pullRequests![0]!.state = 'merged';
    const check = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(check.landed).toContain(flock.id);
    expect(check.notes).toBe(1);
    expect(github.comments).toHaveLength(1);
    const issue = await getFlockIssue(t.db, orgId, flock.id);
    expect(issue?.issueStatus).toBe('shipped');
  });

  it('the checker-shipped flock still lands, and a linked issue with no pull request is unaffected (D-2)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
    const repoFixture: GithubRepoFixture = {
      repo: 'birdseed/app',
      issues: [
        {
          repo: 'birdseed/app',
          number: 250,
          title: 'Upload limits drop',
          state: 'open',
          url: 'https://github.com/birdseed/app/issues/250',
        },
        {
          repo: 'birdseed/app',
          number: 260,
          title: 'Dark mode flickers',
          state: 'open',
          url: 'https://github.com/birdseed/app/issues/260',
        },
      ],
      pullRequests: [],
    };
    const github = createGithubDouble({ repos: [repoFixture] });

    const shipped = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Upload limits drop',
      fingerprint: 'upload limits drop',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: shipped.id,
      repo: 'birdseed/app',
      issueNumber: 250,
      linkedById: userId,
    });
    const oss = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Ossie Ward',
      customerEmail: `ossie+${++seedCounter}+@fieldnote.example`,
      channel: 'gmail',
      body: 'upload limits drop',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: oss,
      messageText: 'upload limits drop',
      channel: 'gmail',
    });

    const open = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Dark mode flickers',
      fingerprint: 'dark mode flickers',
    });
    await linkIssue(t.db, github, {
      organizationId: orgId,
      flockId: open.id,
      repo: 'birdseed/app',
      issueNumber: 260,
      linkedById: userId,
    });
    await updateFlockIssueStatus(t.db, {
      organizationId: orgId,
      flockId: shipped.id,
      issueStatus: 'shipped',
    });

    // One sweep: the checker-shipped flock lands without any GitHub
    // read; the flock whose issue has no pull request stays in the air.
    const check = await checkFlockLandings(t.db, github, connectors, {
      organizationId: orgId,
    });
    expect(check.landed).toContain(shipped.id);
    expect(check.landed).not.toContain(open.id);
    expect(github.comments).toHaveLength(1);
    expect(gmail.outbox).toHaveLength(1);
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
      messageTexts: [
        'keyboard shortcuts do nothing',
        'shortcuts stopped working',
        'my shortcuts do nothing',
      ],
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

  it('raises a hunch from the intake clustering step at three customers (K-3)', async () => {
    // Two different customers below the threshold raise nothing.
    for (const name of ['Hana Ito', 'Marco Diaz']) {
      await seedConversation(t, {
        organizationId: orgId,
        pigeonholeId: holeId,
        customerName: name,
        customerEmail: `${name.split(' ')[0]!.toLowerCase()}+${++seedCounter}@walkthrough.example`,
        channel: 'gmail',
        body: 'the mobile app crashes on launch',
      });
    }
    const below = await clusterHunches(t.db, { organizationId: orgId });
    expect(below.raised).toBe(false);

    // A third different customer with the same problem raises the hunch.
    // The words are identical to the first two: clustering groups by
    // fingerprint, and three distinct customers at one fingerprint is
    // the threshold.
    await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Selin Aksoy',
      customerEmail: `selin+${++seedCounter}@walkthrough.example`,
      channel: 'gmail',
      body: 'the mobile app crashes on launch',
    });
    const at = await clusterHunches(t.db, { organizationId: orgId });
    expect(at.raised).toBe(true);
    expect(at.fingerprints).toHaveLength(1);
    const open = await listOpenHunches(t.db, orgId);
    const raised = open.find((candidate) => candidate.fingerprint === at.fingerprints[0]);
    expect(raised).toBeTruthy();
    expect(raised!.customerCount).toBe(3);
  });

  it('raises a second distinct fingerprint while a hunch is already live (K-3)', async () => {
    // A dedicated organization: this file's other tests share the default
    // org, and their conversations would pollute the group counts here.
    const org = await t.db.insert(organization).values(buildOrganization()).returning();
    const myOrgId = org[0]!.id;
    const hole = await t.db
      .insert(pigeonhole)
      .values(buildPigeonhole({ organizationId: myOrgId }))
      .returning();
    const myHoleId = hole[0]!.id;

    const crashFingerprint = fingerprintFromText('the mobile app crashes on launch');
    const codesFingerprint = fingerprintFromText('two factor codes never arrive');

    // The first problem's group reaches the threshold and raises its own
    // hunch: the "seeded" hunch a later intake must not hide behind.
    for (const name of ['Hana Ito', 'Marco Diaz', 'Selin Aksoy']) {
      await seedConversation(t, {
        organizationId: myOrgId,
        pigeonholeId: myHoleId,
        customerName: name,
        customerEmail: `crash-${++seedCounter}@walkthrough.example`,
        channel: 'gmail',
        body: 'the mobile app crashes on launch',
      });
    }
    const first = await clusterHunches(t.db, { organizationId: myOrgId });
    expect(first.raised).toBe(true);
    expect(first.fingerprints).toEqual([crashFingerprint]);

    // A second distinct problem from three other customers: its group is
    // examined too, and its own hunch is raised alongside the first.
    for (const name of ['Nell Abara', 'Viktor Reyes', 'Tomas Brandt']) {
      await seedConversation(t, {
        organizationId: myOrgId,
        pigeonholeId: myHoleId,
        customerName: name,
        customerEmail: `codes-${++seedCounter}@walkthrough.example`,
        channel: 'gmail',
        body: 'two factor codes never arrive',
      });
    }
    const second = await clusterHunches(t.db, { organizationId: myOrgId });
    expect(second.raised).toBe(true);
    expect(second.fingerprints).toContain(codesFingerprint);

    // Both groups are upserted: the seeded hunch keeps its sample and the
    // new one exists with its own three customers.
    const open = await listOpenHunches(t.db, myOrgId);
    const byFingerprint = new Map(open.map((hunch) => [hunch.fingerprint, hunch]));
    expect(byFingerprint.get(crashFingerprint)?.customerCount).toBe(3);
    expect(byFingerprint.get(codesFingerprint)?.customerCount).toBe(3);
  });

  it('retries only the missed notes, once each (K-11)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail }; // no Slack connector
    const github = createGithubDouble();

    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Search returns stale results',
      fingerprint: 'search returns stale results',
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
      customerEmail: `nell+${++seedCounter}@fieldnote.example`,
      channel: 'gmail',
      body: 'search returns stale results',
    });
    const viktor = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Viktor Reyes',
      customerEmail: null,
      channel: 'slack',
      body: 'search returns stale results',
      externalThreadId: 'T1.thread3',
      externalChannelId: 'C-flocks',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'search returns stale results',
      channel: 'gmail',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: viktor,
      messageText: 'search returns stale results',
      channel: 'gmail',
    });

    const landed = await landFlock(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(landed.ok).toBe(true);
    if (!landed.ok) return;
    expect(landed.told).toBe(1);
    expect(landed.failed).toBe(1);

    // The flight's outcome row records the partial case (K-11).
    const flight = await getReturnFlight(t.db, orgId, flock.id);
    expect(flight?.outcome).toBe('partial');
    expect(flight?.failedCount).toBe(1);
    const missed = await listUndeliveredReturnFlightNotes(t.db, orgId, flight!.id);
    expect(missed).toHaveLength(1);

    // The workspace connects Slack, then the retry sends once more, only
    // to the person who was missed.
    const slack = createSlackDouble();
    const retryConnectors: FlockDeliveryConnectors = { gmail, slack };
    const retry = await retryMissedReturnFlightNotes(t.db, retryConnectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.sent).toBe(1);
      expect(retry.failed).toBe(0);
    }
    // Nell (already told) gets no second email: the retry went to Viktor
    // on Slack, so the email outbox is unchanged.
    expect(gmail.outbox).toHaveLength(1);
    // Viktor's missed note went out on his Slack thread.
    expect(slack.outbox).toHaveLength(1);
    expect(slack.outbox[0]!.threadId).toBe('T1.thread3');
    const notes = await listReturnFlightNotes(t.db, orgId, flight!.id);
    expect(notes.filter((note) => note.delivered)).toHaveLength(2);

    // A second retry with nobody left sends nothing.
    const again = await retryMissedReturnFlightNotes(t.db, retryConnectors, {
      organizationId: orgId,
      flockId: flock.id,
    });
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect(again.sent).toBe(0);
    }
    expect(gmail.outbox).toHaveLength(1);
    expect(slack.outbox).toHaveLength(1);
  });

  it('writes the flock update into each customer thread and the card history (K-12)', async () => {
    const gmail = createGmailDouble();
    const connectors: FlockDeliveryConnectors = { gmail };
    const flock = await createFlock(t.db, {
      organizationId: orgId,
      title: 'Dark mode, please',
      fingerprint: 'dark mode please',
    });
    const nell = await seedConversation(t, {
      organizationId: orgId,
      pigeonholeId: holeId,
      customerName: 'Nell Abara',
      customerEmail: `nell+${++seedCounter}@fieldnote.example`,
      channel: 'gmail',
      body: 'dark mode please',
    });
    await autoJoinFlock(t.db, {
      organizationId: orgId,
      conversationId: nell,
      messageText: 'dark mode please',
      channel: 'gmail',
    });

    const sent = await sendFlockUpdate(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
      senderId: userId,
      senderName: 'Wren',
      body: 'The fix is live for everyone now.',
    });
    expect(sent.ok).toBe(true);

    // The update appears in the customer's own thread, the prototype's
    // words: "Hi Nell, <the update text>." with the sender named on the
    // card, not in the body.
    const thread = await listMessages(t.db, orgId, nell);
    const update = thread.find(
      (row) => row.direction === 'outgoing' && row.body.includes('The fix is live'),
    );
    expect(update).toBeTruthy();
    expect(update!.body).toBe('Hi Nell, The fix is live for everyone now.');

    // A second send reaches the person once per update, and the card
    // history keeps both updates with sender and reach.
    const second = await sendFlockUpdate(t.db, connectors, {
      organizationId: orgId,
      flockId: flock.id,
      senderId: userId,
      senderName: 'Wren',
      body: 'Dark mode ships next week.',
    });
    expect(second.ok).toBe(true);
    const threadAfter = await listMessages(t.db, orgId, nell);
    expect(
      threadAfter.filter((row) => row.direction === 'outgoing' && row.body.startsWith('Hi Nell,')),
    ).toHaveLength(2);
  });

  describe('starter taps and anonymous visitors (todo_9ZUL3BxR)', () => {
    // A dedicated organization: the tap and evidence counts below assume
    // a workspace whose only traffic is what this test seeds.
    let tapOrgId: string;
    let tapHoleId: string;

    beforeAll(async () => {
      const org = await t.db.insert(organization).values(buildOrganization()).returning();
      tapOrgId = org[0]!.id;
      const hole = await t.db
        .insert(pigeonhole)
        .values(buildPigeonhole({ organizationId: tapOrgId }))
        .returning();
      tapHoleId = hole[0]!.id;
    });

    /** The widget's first suggested starter, tapped verbatim. */
    const TAPPED_STARTER = 'I have a question about billing';

    /**
     * One anonymous chat visitor tapping a starter: a chat-visitor
     * customer row (the upsert's synthetic email shape) whose incoming
     * chat message is the starter's exact words.
     */
    async function seedStarterTap(n: number): Promise<string> {
      return seedConversation(t, {
        organizationId: tapOrgId,
        pigeonholeId: tapHoleId,
        customerName: `Chat visitor ${n}`,
        customerEmail: `chat-visitor-token-${n}@chat.pigeon.invalid`,
        channel: 'chat',
        body: TAPPED_STARTER,
      });
    }

    it('does not raise a hunch from five identical starter taps', async () => {
      for (let n = 1; n <= 5; n += 1) {
        await seedStarterTap(n);
      }
      const clustered = await clusterHunches(t.db, { organizationId: tapOrgId });
      // Five taps are not five written reports: no hunch may gather.
      expect(clustered.raised).toBe(false);
      expect(await listOpenHunches(t.db, tapOrgId)).toHaveLength(0);
    });

    it('does not auto-join an open flock from a starter tap', async () => {
      const flock = await createFlock(t.db, {
        organizationId: tapOrgId,
        title: 'Billing questions',
        fingerprint: fingerprintFromText(TAPPED_STARTER),
      });
      const joined = await autoJoinFlock(t.db, {
        organizationId: tapOrgId,
        conversationId: await seedStarterTap(6),
        messageText: TAPPED_STARTER,
        channel: 'chat',
      });
      expect(joined).toBeUndefined();
      const members = await listFlockMembers(t.db, tapOrgId, flock.id);
      expect(members).toHaveLength(0);
    });

    it('refuses to make a flock from a hunch that sampled only starter taps (todo_raGWGBlU)', async () => {
      // The live defect's shape: a hunch raised before the clustering
      // excluded taps, whose sample is five chat visitors who each tapped
      // the starter and wrote nothing. raiseHunch is the direct seam,
      // so the test builds that hunch through it and asks for the flock.
      const tapConversationIds: string[] = [];
      for (let n = 11; n <= 15; n += 1) {
        tapConversationIds.push(await seedStarterTap(n));
      }
      const raised = await raiseHunch(t.db, {
        organizationId: tapOrgId,
        messageTexts: tapConversationIds.map(() => TAPPED_STARTER),
        distinctCustomers: 5,
        conversationIds: tapConversationIds,
      });
      expect(raised.raised).toBe(true);

      const made = await makeFlockFromHunch(t.db, {
        organizationId: tapOrgId,
        hunchId: raised.hunchId!,
      });
      expect(made.ok).toBe(false);
      if (!made.ok) {
        expect(made.reason).toBe('starter_taps_only');
      }
      // Nothing was built: no flock row, no members, and the hunch is
      // still open, untouched by the refused action.
      const openAfter = await listOpenHunches(t.db, tapOrgId);
      const hunchAfter = openAfter.find((hunch) => hunch.id === raised.hunchId);
      expect(hunchAfter).toBeTruthy();
      expect(hunchAfter!.flockId).toBeNull();
    });

    it("builds a mixed hunch's flock from the written evidence alone (todo_raGWGBlU)", async () => {
      // What the code can distinguish is per conversation: a
      // conversation holds the flock only if something written (not a
      // tapped starter) was said in it. Two written reports and two
      // tap-only chats raise nothing, but the hunch raised directly from
      // all four must keep the written two and drop the taps.
      const writtenOrg = await t.db.insert(organization).values(buildOrganization()).returning();
      const writtenOrgId = writtenOrg[0]!.id;
      const writtenHole = await t.db
        .insert(pigeonhole)
        .values(buildPigeonhole({ organizationId: writtenOrgId }))
        .returning();
      const writtenConversationIds: string[] = [];
      for (const name of ['Ada Lin', 'Marco Diaz', 'Selin Aksoy']) {
        writtenConversationIds.push(
          await seedConversation(t, {
            organizationId: writtenOrgId,
            pigeonholeId: writtenHole[0]!.id,
            customerName: name,
            customerEmail: `${name.split(' ')[0]!.toLowerCase()}-written@walkthrough.example`,
            channel: 'gmail',
            body: 'I have a question about billing',
          }),
        );
      }
      for (let n = 16; n <= 17; n += 1) {
        writtenConversationIds.push(await seedStarterTap(n));
      }
      const raised = await raiseHunch(t.db, {
        organizationId: writtenOrgId,
        messageTexts: writtenConversationIds.map(() => TAPPED_STARTER),
        distinctCustomers: 3,
        conversationIds: writtenConversationIds,
      });
      expect(raised.raised).toBe(true);

      const made = await makeFlockFromHunch(t.db, {
        organizationId: writtenOrgId,
        hunchId: raised.hunchId!,
      });
      expect(made.ok).toBe(true);
      if (made.ok) {
        // Three people, all from written conversations; the tap-only
        // visitors were never asked to join.
        expect(made.people).toBe(3);
        const flockMembers = await listFlockMembers(t.db, writtenOrgId, made.flockId);
        expect(flockMembers.map((member) => member.customerName).sort()).toEqual([
          'Ada Lin',
          'Marco Diaz',
          'Selin Aksoy',
        ]);
      }
    });

    it('counts only the written messages when taps and real reports mix', async () => {
      const mixedOrg = await t.db.insert(organization).values(buildOrganization()).returning();
      const mixedOrgId = mixedOrg[0]!.id;
      const mixedHole = await t.db
        .insert(pigeonhole)
        .values(buildPigeonhole({ organizationId: mixedOrgId }))
        .returning();
      const mixedHoleId = mixedHole[0]!.id;
      // Two written reports: below the threshold on their own.
      for (const name of ['Ada Lin', 'Marco Diaz']) {
        await seedConversation(t, {
          organizationId: mixedOrgId,
          pigeonholeId: mixedHoleId,
          customerName: name,
          customerEmail: `${name.split(' ')[0]!.toLowerCase()}-mixed@walkthrough.example`,
          channel: 'gmail',
          body: 'I have a question about billing',
        });
      }
      for (let n = 7; n <= 9; n += 1) {
        await seedConversation(t, {
          organizationId: mixedOrgId,
          pigeonholeId: mixedHoleId,
          customerName: `Chat visitor ${n}`,
          customerEmail: `chat-visitor-token-${n}@chat.pigeon.invalid`,
          channel: 'chat',
          body: TAPPED_STARTER,
        });
      }
      const below = await clusterHunches(t.db, { organizationId: mixedOrgId });
      // Two real messages plus three taps: the taps add no evidence, so
      // the hunch threshold is not met.
      expect(below.raised).toBe(false);

      // A third written report carries the group over the threshold on
      // its own, and the sample counts people, not taps: three.
      await seedConversation(t, {
        organizationId: mixedOrgId,
        pigeonholeId: mixedHoleId,
        customerName: 'Selin Aksoy',
        customerEmail: 'selin-mixed@walkthrough.example',
        channel: 'gmail',
        body: 'I have a question about billing',
      });
      const at = await clusterHunches(t.db, { organizationId: mixedOrgId });
      expect(at.raised).toBe(true);
      let open = await listOpenHunches(t.db, mixedOrgId);
      expect(open).toHaveLength(1);
      // The sample counts people, not taps: three written reports, all
      // from known identities, so the honest word is teams.
      expect(open[0]!.customerCount).toBe(3);
      expect(open[0]!.sampleSize).toBe(3);
      const knownSample = open[0]!.sampleConversationIds ?? [];
      expect(await hunchSampleIsAllKnownIdentities(t.db, mixedOrgId, knownSample)).toBe(true);
      expect(hunchBannerLine(open[0]!.sampleSize, open[0]!.fingerprint, true)).toContain(
        'from 3 different teams.',
      );

      // A fourth person joins by typing in the chat — the same content
      // words, so the same fingerprint, but not the starter's exact
      // string, so it is a written sentence, not a tap — and they are an
      // anonymous visitor. The refreshed sample mixes known identities
      // with an anonymous one, so the neutral word covers it: never teams.
      await seedConversation(t, {
        organizationId: mixedOrgId,
        pigeonholeId: mixedHoleId,
        customerName: 'Chat visitor 10',
        customerEmail: 'chat-visitor-token-10@chat.pigeon.invalid',
        channel: 'chat',
        body: 'I have a question about billing!',
      });
      await clusterHunches(t.db, { organizationId: mixedOrgId });
      open = await listOpenHunches(t.db, mixedOrgId);
      expect(open).toHaveLength(1);
      expect(open[0]!.customerCount).toBe(4);
      const mixedSample = open[0]!.sampleConversationIds ?? [];
      const allKnown = await hunchSampleIsAllKnownIdentities(t.db, mixedOrgId, mixedSample);
      expect(allKnown).toBe(false);
      const line = hunchBannerLine(open[0]!.sampleSize, open[0]!.fingerprint, allKnown);
      expect(line).not.toContain('teams');
      expect(line).toContain('from 4 different visitors.');
    });

    it('says teams only when every sample identity is known (todo_9ZUL3BxR)', async () => {
      const knownOrg = await t.db.insert(organization).values(buildOrganization()).returning();
      const knownOrgId = knownOrg[0]!.id;
      const knownHole = await t.db
        .insert(pigeonhole)
        .values(buildPigeonhole({ organizationId: knownOrgId }))
        .returning();
      for (const email of ['ada@lumen.example', 'marco@acme.example', 'selin@vh.example']) {
        await seedConversation(t, {
          organizationId: knownOrgId,
          pigeonholeId: knownHole[0]!.id,
          customerName: email.split('@')[0]!,
          customerEmail: email,
          channel: 'gmail',
          body: 'the mobile app crashes on launch',
        });
      }
      const clustered = await clusterHunches(t.db, { organizationId: knownOrgId });
      expect(clustered.raised).toBe(true);
      const open = await listOpenHunches(t.db, knownOrgId);
      const allKnown = await hunchSampleIsAllKnownIdentities(
        t.db,
        knownOrgId,
        open[0]!.sampleConversationIds ?? [],
      );
      expect(allKnown).toBe(true);
      expect(hunchBannerLine(open[0]!.sampleSize, open[0]!.fingerprint, allKnown)).toContain(
        'from 3 different teams.',
      );
    });

    describe('the banner rendering decision (design sweep F-1)', () => {
      it('never renders the banner for a hunch that sampled only starter taps', async () => {
        // The Dec 10 verification finding: the retest's hunch — five
        // tapping visitors, nothing written — stayed open after #239
        // deleted its flock and refused its remake, and the page drew
        // the banner for it anyway. The hunch exists and stays open, but
        // the render decision classifies its evidence composition and
        // gives it no banner; the make-time refusal stays as backstop.
        const tapConversationIds: string[] = [];
        for (let n = 18; n <= 22; n += 1) {
          tapConversationIds.push(await seedStarterTap(n));
        }
        const raised = await raiseHunch(t.db, {
          organizationId: tapOrgId,
          messageTexts: tapConversationIds.map(() => TAPPED_STARTER),
          distinctCustomers: 5,
          conversationIds: tapConversationIds,
        });
        expect(raised.raised).toBe(true);

        const open = await listOpenHunches(t.db, tapOrgId);
        expect(open.length).toBeGreaterThan(0);
        expect(await firstRenderableHunch(t.db, { organizationId: tapOrgId }, open)).toBeNull();
      });

      it('still renders the banner for a hunch with written messages', async () => {
        const org = await t.db.insert(organization).values(buildOrganization()).returning();
        const orgId = org[0]!.id;
        const hole = await t.db
          .insert(pigeonhole)
          .values(buildPigeonhole({ organizationId: orgId }))
          .returning();
        const writtenIds: string[] = [];
        for (const name of ['Ada Lin', 'Marco Diaz', 'Selin Aksoy']) {
          writtenIds.push(
            await seedConversation(t, {
              organizationId: orgId,
              pigeonholeId: hole[0]!.id,
              customerName: name,
              customerEmail: `${name.split(' ')[0]!.toLowerCase()}-banner@walkthrough.example`,
              channel: 'gmail',
              body: 'I have a question about billing',
            }),
          );
        }
        const raised = await raiseHunch(t.db, {
          organizationId: orgId,
          messageTexts: writtenIds.map(() => 'I have a question about billing'),
          distinctCustomers: 3,
          conversationIds: writtenIds,
        });
        expect(raised.raised).toBe(true);

        const open = await listOpenHunches(t.db, orgId);
        const renderable = await firstRenderableHunch(t.db, { organizationId: orgId }, open);
        expect(renderable?.id).toBe(raised.hunchId);
      });

      it('skips a newer tap-only hunch so an older written hunch surfaces', async () => {
        // K-2's turn-taking: the banner shows one hunch at a time, the
        // newest first. A tap-only hunch that arrives later must not
        // crowd out the written hunch behind it — it renders nothing.
        const org = await t.db.insert(organization).values(buildOrganization()).returning();
        const orgId = org[0]!.id;
        const hole = await t.db
          .insert(pigeonhole)
          .values(buildPigeonhole({ organizationId: orgId }))
          .returning();
        const writtenIds: string[] = [];
        for (const name of ['Ada Lin', 'Marco Diaz', 'Selin Aksoy']) {
          writtenIds.push(
            await seedConversation(t, {
              organizationId: orgId,
              pigeonholeId: hole[0]!.id,
              customerName: name,
              customerEmail: `${name.split(' ')[0]!.toLowerCase()}-banner2@walkthrough.example`,
              channel: 'gmail',
              // A different problem from the taps': fingerprints group by
              // content, so one text here would upsert into the same
              // hunch row the taps later refresh.
              body: 'the mobile app crashes on launch',
            }),
          );
        }
        const writtenHunch = await raiseHunch(t.db, {
          organizationId: orgId,
          messageTexts: writtenIds.map(() => 'the mobile app crashes on launch'),
          distinctCustomers: 3,
          conversationIds: writtenIds,
        });
        // Then the defect's shape arrives, newer: five visitors tapping.
        const tapIds: string[] = [];
        for (let n = 23; n <= 27; n += 1) {
          tapIds.push(
            await seedConversation(t, {
              organizationId: orgId,
              pigeonholeId: hole[0]!.id,
              customerName: `Chat visitor ${n}`,
              customerEmail: `chat-visitor-token-${n}@chat.pigeon.invalid`,
              channel: 'chat',
              body: TAPPED_STARTER,
            }),
          );
        }
        const tapHunch = await raiseHunch(t.db, {
          organizationId: orgId,
          messageTexts: tapIds.map(() => TAPPED_STARTER),
          distinctCustomers: 5,
          conversationIds: tapIds,
        });
        expect(tapHunch.raised).toBe(true);

        const open = await listOpenHunches(t.db, orgId);
        expect(open[0]!.id).toBe(tapHunch.hunchId);
        const renderable = await firstRenderableHunch(t.db, { organizationId: orgId }, open);
        expect(renderable?.id).toBe(writtenHunch.hunchId);
      });

      it('does not let later written chat in a sampled conversation vouch for the hunch (Dec 10 retest of #257)', async () => {
        // The production defect's exact shape: a visitor taps the
        // starter — that tap carries the conversation into the hunch's
        // sample — and then keeps typing unrelated things in the same
        // thread. Those later words are written evidence for whatever
        // they are about, but not for the hunch's billing fingerprint,
        // so they must not vouch the tap-only hunch into the banner.
        const tapConversationIds: string[] = [];
        for (let n = 28; n <= 32; n += 1) {
          tapConversationIds.push(await seedStarterTap(n));
        }
        // One sampled visitor writes after the tap — unrelated chat,
        // none of it about billing.
        const chatter = tapConversationIds[0]!;
        await t.db.insert(message).values(
          buildMessage({
            organizationId: tapOrgId,
            conversationId: chatter,
            direction: 'incoming',
            channel: 'chat',
            body: 'Testing Enter to send',
          }),
        );
        const raised = await raiseHunch(t.db, {
          organizationId: tapOrgId,
          messageTexts: tapConversationIds.map(() => TAPPED_STARTER),
          distinctCustomers: 5,
          conversationIds: tapConversationIds,
        });
        expect(raised.raised).toBe(true);

        const open = await listOpenHunches(t.db, tapOrgId);
        // The pre-fix render filter (any written message in the sample)
        // returns the hunch here; the fingerprint-scoped one must not.
        const billingHunch = open.find((row) => row.id === raised.hunchId)!;
        expect(billingHunch).toBeDefined();
        expect(await hunchHasWrittenEvidenceForFingerprint(t.db, tapOrgId, billingHunch)).toBe(
          false,
        );
        expect(await firstRenderableHunch(t.db, { organizationId: tapOrgId }, open)).toBeNull();
        expect(await listOpenHunches(t.db, tapOrgId)).toHaveLength(open.length);
      });

      it('still renders a hunch whose written evidence matches its fingerprint', async () => {
        // The written-report path keeps working: three visitors writing
        // the hunch's own words, one of them adding more of the same.
        // A problem wording of its own, so this raises a fresh hunch row
        // rather than upserting the taps' billing fingerprint above.
        const PROBLEM = 'Invoice totals are wrong after export';
        const writtenIds: string[] = [];
        for (const name of ['Ada Lin', 'Marco Diaz', 'Selin Aksoy']) {
          writtenIds.push(
            await seedConversation(t, {
              organizationId: tapOrgId,
              pigeonholeId: tapHoleId,
              customerName: name,
              customerEmail: `${name.split(' ')[0]!.toLowerCase()}-banner3@walkthrough.example`,
              channel: 'gmail',
              body: PROBLEM,
            }),
          );
        }
        await t.db.insert(message).values(
          buildMessage({
            organizationId: tapOrgId,
            conversationId: writtenIds[0]!,
            direction: 'incoming',
            channel: 'gmail',
            body: PROBLEM,
          }),
        );
        const raised = await raiseHunch(t.db, {
          organizationId: tapOrgId,
          messageTexts: writtenIds.map(() => PROBLEM),
          distinctCustomers: 3,
          conversationIds: writtenIds,
        });
        expect(raised.raised).toBe(true);

        const open = await listOpenHunches(t.db, tapOrgId);
        const invoiceHunch = open.find((row) => row.id === raised.hunchId)!;
        expect(invoiceHunch).toBeDefined();
        expect(await hunchHasWrittenEvidenceForFingerprint(t.db, tapOrgId, invoiceHunch)).toBe(
          true,
        );
        const renderable = await firstRenderableHunch(t.db, { organizationId: tapOrgId }, open);
        expect(renderable?.id).toBe(raised.hunchId);
      });
    });
  });
});
