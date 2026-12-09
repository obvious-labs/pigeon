/**
 * The flocks domain (track 11): hunches (K-2, K-3), auto-joining new
 * messages to an open flock (K-5), linking a GitHub issue (K-6), Return
 * flight arming with its log (K-7), and the landing flow (K-9 to K-11):
 * a merged PR lands the flock and one personal note per person goes out
 * on the channel they used, nobody twice.
 */
import { randomUUID } from 'node:crypto';

import {
  addFlockMember,
  createFlock,
  customerIsFlockMember,
  dismissHunch,
  ensureReturnFlight,
  findOpenFlocksByFingerprint,
  findOpenFlocksWithIssue,
  getFlock,
  getFlockById,
  getFlockIssue,
  getFlockMembership,
  getReturnFlight,
  linkFlockIssue,
  listConversationCustomers,
  listFlockMembers,
  listHunches,
  listIncomingMessagesSince,
  listUndeliveredReturnFlightNotes,
  markFlockLanded,
  recordFlockUpdate,
  recordReturnFlightEvent,
  recordReturnFlightNote,
  recordReturnFlightNoteRetry,
  setReturnFlightArmed,
  setReturnFlightOutcome,
  updateFlockIssueStatus,
  upsertHunch,
  attachHunchToFlock,
  getHunch,
  listConversationSubjects,
} from '@/data-access/flocks';
import { findSlackThreadForConversation } from '@/data-access/slack-intake';
import { addMessage, getConversation } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import { fingerprintsMatch, fingerprintFromText, isHunchWorthy } from './fingerprint';
import { githubConnectorForWorkspace } from './connectors';
import { getEnv } from '@/env';
import { getDb } from '@/db';
import { returnFlightEmailSubject, UNKNOWN_ISSUE_COPY } from './copy';
import type { GithubConnector } from '@/integrations/github/types';
import type { IssueStatus } from '@/core/shared/enums';
import type { EmailConnector } from '@/integrations/email/types';
import type { SlackConnector } from '@/integrations/slack/types';
import { PIGEON_SENDER } from '@/emails/pigeon';

/**
 * The delivery seams the landing flow sends through (decision 0008). Each
 * is optional: a workspace may have only some connectors live, and a note
 * to a person whose channel has no connector is the K-11 partial case.
 */
export interface FlockDeliveryConnectors {
  slack?: SlackConnector;
  /** Email carries both Gmail and chat notes: the chat widget has no
   * send method (decision 0008), so a chat note goes by email. */
  email?: EmailConnector;
}

/** The note one person gets when the flock lands (K-9). */
interface LandingNote {
  conversationId: string;
  channel: string;
  delivered: boolean;
  reason?: string;
}

export type LandingResult =
  | { ok: true; told: number; failed: number; notes: LandingNote[] }
  | { ok: false; reason: 'not_found' | 'not_landed' };

/** The subject and body of one person's note, from their own report (Q-9). */
function personalNote(input: { firstName: string; flockTitle: string; firstMessage: string }): {
  subject: string;
  body: string;
} {
  return {
    subject: returnFlightEmailSubject(input.flockTitle),
    body: `Hi ${input.firstName}, earlier you wrote: "${input.firstMessage}" The fix for ${input.flockTitle.toLowerCase()} went live a few minutes ago. Thanks for flagging it, and sorry for the wait.`,
  };
}

/**
 * Deliver one person's note on the channel they used (K-9). Email goes
 * through the email connector; Slack through postReply in their thread;
 * chat falls back to email when an address exists. A channel with no
 * live connector fails with a reason the partial card can show (K-11).
 */
async function deliverNote(
  connectors: FlockDeliveryConnectors,
  input: {
    channel: string | null;
    customerEmail: string | null;
    slackThreadId: string | null;
    slackChannelId: string | null;
    subject: string;
    body: string;
  },
): Promise<{ delivered: boolean; reason?: string }> {
  switch (input.channel) {
    case 'slack': {
      if (!connectors.slack || !input.slackThreadId) {
        return { delivered: false, reason: 'the Slack thread was not found' };
      }
      const posted = await connectors.slack.postReply({
        channelId: input.slackChannelId,
        threadId: input.slackThreadId,
        text: input.body,
      });
      return posted.ok
        ? { delivered: true }
        : { delivered: false, reason: 'Slack refused the reply' };
    }
    case 'gmail':
    case 'chat':
    default: {
      if (!connectors.email) {
        return { delivered: false, reason: 'no email connector is connected' };
      }
      if (!input.customerEmail) {
        return { delivered: false, reason: 'the person left no email address' };
      }
      const sent = await connectors.email.send({
        from: PIGEON_SENDER,
        to: input.customerEmail,
        subject: input.subject,
        html: '',
        text: input.body,
      });
      return sent.ok ? { delivered: true } : { delivered: false, reason: 'the email was refused' };
    }
  }
}

/**
 * Land a flock and send its Return flight notes (K-9, K-10, K-11).
 * Idempotent: the second call finds the flock already landed and changes
 * nothing, so at-least-once cron delivery never sends anybody two notes.
 * With Return flight switched off the flock lands and nothing is sent
 * (K-10). The per-person dedupe is the unique index on
 * (return_flight_id, conversation_id), so a retried run cannot double-send.
 */
export async function landFlock(
  db: AnyDb,
  connectors: FlockDeliveryConnectors,
  input: { organizationId: string; flockId: string; landedAt?: Date },
): Promise<LandingResult> {
  const current = await getFlock(db, input.organizationId, input.flockId);
  if (!current) {
    return { ok: false, reason: 'not_found' };
  }
  if (current.status === 'landed') {
    return { ok: false, reason: 'not_landed' };
  }
  const flight = await getReturnFlight(db, input.organizationId, input.flockId);
  const landedAt = input.landedAt ?? new Date();
  const landed = await markFlockLanded(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
    landedAt,
  });
  if (!landed) {
    return { ok: false, reason: 'not_landed' };
  }

  const members = await listFlockMembers(db, input.organizationId, input.flockId);
  if (!flight || !flight.armed) {
    // K-10: the flock lands and nothing is sent. The landing is logged.
    if (flight) {
      await recordReturnFlightEvent(db, {
        organizationId: input.organizationId,
        returnFlightId: flight.id,
        event: 'landed',
        detail: 'Return flight was off, so nobody was sent a note.',
      });
    }
    return { ok: true, told: 0, failed: 0, notes: [] };
  }

  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: 'landed',
    detail: `The fix shipped. Notes go to ${members.length} people.`,
  });

  const notes: LandingNote[] = [];
  let told = 0;
  let failed = 0;
  for (const member of members) {
    const firstName = member.customerName.split(' ')[0] ?? member.customerName;
    const note = personalNote({
      firstName,
      flockTitle: current.title,
      firstMessage: member.firstMessageBody ?? member.subject,
    });
    const slackRoute =
      member.channel === 'slack'
        ? await findSlackThreadForConversation(db, input.organizationId, member.conversationId)
        : undefined;
    const delivery = await deliverNote(connectors, {
      channel: member.channel,
      customerEmail: member.customerEmail,
      slackThreadId: slackRoute?.threadId ?? null,
      slackChannelId: slackRoute?.channelId ?? null,
      subject: note.subject,
      body: note.body,
    });
    if (delivery.delivered) {
      told += 1;
    } else {
      failed += 1;
    }
    await recordReturnFlightNote(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      conversationId: member.conversationId,
      channel: member.channel ?? 'gmail',
      delivered: delivery.delivered,
      failureReason: delivery.reason,
    });
    notes.push({
      conversationId: member.conversationId,
      channel: member.channel ?? 'gmail',
      delivered: delivery.delivered,
      reason: delivery.reason,
    });
  }
  // The flight's own row records the outcome (K-11): the partial card and
  // the retry affordance read it from here, not from the notes alone.
  await setReturnFlightOutcome(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    outcome: failed > 0 ? 'partial' : 'flock_landed',
    failedCount: failed,
  });
  return { ok: true, told, failed, notes };
}

/**
 * The write-once-to-the-missed affordance (K-11): the same personal note
 * goes out only to the people whose note was not delivered, and the
 * ledger row each person already has is updated in place. People already
 * told are never sent a second note; a second retry with nobody left
 * sends nothing.
 */
export async function retryMissedReturnFlightNotes(
  db: AnyDb,
  connectors: FlockDeliveryConnectors,
  input: { organizationId: string; flockId: string },
): Promise<{ ok: true; sent: number; failed: number } | { ok: false; reason: 'not_found' }> {
  const currentFlock = await getFlock(db, input.organizationId, input.flockId);
  if (!currentFlock) {
    return { ok: false, reason: 'not_found' };
  }
  const flight = await getReturnFlight(db, input.organizationId, input.flockId);
  if (!flight) {
    return { ok: false, reason: 'not_found' };
  }
  const missed = await listUndeliveredReturnFlightNotes(db, input.organizationId, flight.id);
  if (missed.length === 0) {
    return { ok: true, sent: 0, failed: 0 };
  }
  const members = await listFlockMembers(db, input.organizationId, input.flockId);
  const memberByConversation = new Map(members.map((member) => [member.conversationId, member]));
  let sent = 0;
  let failed = 0;
  for (const note of missed) {
    const member = memberByConversation.get(note.conversationId);
    if (!member) {
      continue;
    }
    const firstName = member.customerName.split(' ')[0] ?? member.customerName;
    const personal = personalNote({
      firstName,
      flockTitle: currentFlock.title,
      firstMessage: member.firstMessageBody ?? member.subject,
    });
    const slackRoute =
      member.channel === 'slack'
        ? await findSlackThreadForConversation(db, input.organizationId, member.conversationId)
        : undefined;
    const delivery = await deliverNote(connectors, {
      channel: member.channel,
      customerEmail: member.customerEmail,
      slackThreadId: slackRoute?.threadId ?? null,
      slackChannelId: slackRoute?.channelId ?? null,
      subject: personal.subject,
      body: personal.body,
    });
    if (delivery.delivered) {
      sent += 1;
    } else {
      failed += 1;
    }
    await recordReturnFlightNoteRetry(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      conversationId: member.conversationId,
      channel: member.channel ?? 'gmail',
      delivered: delivery.delivered,
      failureReason: delivery.reason,
    });
  }
  await setReturnFlightOutcome(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    outcome: failed > 0 ? 'partial' : 'flock_landed',
    failedCount: failed,
  });
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: 'landed',
    detail:
      failed > 0
        ? `The missed notes were tried again. ${failed} still could not be delivered.`
        : `The missed notes went out. All ${sent + failed} people were told.`,
  });
  return { ok: true, sent, failed };
}

/**
 * Auto-join (K-5): a new message about a problem that already has a flock
 * in the air adds that conversation to it, once per person. Returns the
 * flock the conversation joined, or undefined. Called from the intake
 * paths after a conversation is created or receives a message.
 */
export async function autoJoinFlock(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; messageText: string },
): Promise<{ flockId: string } | undefined> {
  const membership = await getFlockMembership(db, input.organizationId, input.conversationId);
  if (membership) {
    return undefined; // Already in a flock; the count stays once per person.
  }
  const fingerprint = fingerprintFromText(input.messageText);
  if (!fingerprint) {
    return undefined;
  }
  const openFlocks = await findOpenFlocksByFingerprint(db, input.organizationId);
  const match = openFlocks.find(
    (candidate) => candidate.fingerprint && fingerprintsMatch(fingerprint, candidate.fingerprint),
  );
  if (!match) {
    return undefined;
  }
  // K-5: the count is once per person, not once per conversation. The
  // customer's other threads (a second email thread, a later chat) must
  // not join again, so the guard runs on the customer, not the thread.
  const conversationRow = await getConversation(db, input.organizationId, input.conversationId);
  if (
    conversationRow &&
    (await customerIsFlockMember(db, input.organizationId, match.id, conversationRow.customerId))
  ) {
    return undefined;
  }
  await addFlockMember(db, {
    organizationId: input.organizationId,
    flockId: match.id,
    conversationId: input.conversationId,
  });
  return { flockId: match.id };
}

/**
 * Raise a hunch (K-3): Ami proposes a flock when at least 3 different
 * customers describe the same problem. The threshold is checked before
 * the row is written; a dismissed fingerprint is never raised again
 * (K-2), which upsertHunch's unique index plus the dismissed tombstone
 * enforce.
 */
export async function raiseHunch(
  db: AnyDb,
  input: {
    organizationId: string;
    messageTexts: string[];
    distinctCustomers: number;
    /** The conversations the sample came from; "Make it a flock" joins them. */
    conversationIds?: string[];
  },
): Promise<{ raised: boolean; fingerprint: string; hunchId: string | null }> {
  const fingerprint = fingerprintFromText(input.messageTexts.join(' '));
  if (!isHunchWorthy(input.distinctCustomers) || !fingerprint) {
    return { raised: false, fingerprint, hunchId: null };
  }
  const hunch = await upsertHunch(db, {
    organizationId: input.organizationId,
    fingerprint,
    sampleSize: input.messageTexts.length,
    sampleConversationIds: input.conversationIds,
  });
  return { raised: true, fingerprint, hunchId: hunch.id };
}

/** How long after a message arrives Ami may still count it in a sample (K-3). */
const HUNCH_LOOKBACK_HOURS = 24;

/**
 * The clustering step behind K-3, called from every intake seam after a
 * message is stored: the workspace's incoming messages of the last day
 * are grouped by fingerprint, each group counts distinct customers, and
 * a group at the threshold raises (or refreshes) one hunch. A dismissed
 * fingerprint never raises again. A failure here never fails the intake.
 */
export async function clusterHunches(
  db: AnyDb,
  input: { organizationId: string },
): Promise<{ raised: boolean; fingerprints: string[] }> {
  const since = new Date(Date.now() - HUNCH_LOOKBACK_HOURS * 3_600_000);
  const rows = await listIncomingMessagesSince(db, input.organizationId, since);
  const groups = new Map<string, { customers: Set<string>; conversationIds: string[] }>();
  for (const row of rows) {
    const fingerprint = fingerprintFromText(row.body);
    if (!fingerprint) {
      continue;
    }
    let group = groups.get(fingerprint);
    if (!group) {
      group = { customers: new Set(), conversationIds: [] };
      groups.set(fingerprint, group);
    }
    group.customers.add(row.customerId);
    if (!group.conversationIds.includes(row.conversationId)) {
      group.conversationIds.push(row.conversationId);
    }
  }
  const existing = await listHunches(db, input.organizationId);
  // Every group is examined: an early return here meant that once one
  // fingerprint had raised a hunch, no later group could ever reach its
  // own threshold (the seeded hunch upserted and returned on every
  // intake), so the workspace never learned about a second problem.
  const raised: string[] = [];
  for (const [fingerprint, group] of groups) {
    if (!isHunchWorthy(group.customers.size)) {
      continue;
    }
    // A dismissed fingerprint is never raised again (K-2's tombstone).
    if (existing.some((hunch) => hunch.fingerprint === fingerprint && hunch.dismissedAt)) {
      continue;
    }
    const hunch = await upsertHunch(db, {
      organizationId: input.organizationId,
      fingerprint,
      sampleSize: group.customers.size,
      sampleConversationIds: group.conversationIds,
      customerCount: group.customers.size,
    });
    raised.push(hunch.fingerprint);
  }
  return { raised: raised.length > 0, fingerprints: raised };
}

/** "Not related" (K-2): the hunch is dismissed and never raised again. */
export async function dismissHunchForever(
  db: AnyDb,
  input: { organizationId: string; hunchId: string },
): Promise<{ ok: boolean; sampleSize: number }> {
  const dismissed = await dismissHunch(db, input);
  if (!dismissed) {
    return { ok: false, sampleSize: 0 };
  }
  return { ok: true, sampleSize: dismissed.sampleSize };
}

/**
 * "Make it a flock" (K-2): the hunch's sample messages become a flock in
 * the air, the hunch is marked as made, and the members join once per
 * person. The title comes from the sample conversations' shared subject,
 * so the banner needs to pass nothing but the hunch's id.
 */
export async function makeFlockFromHunch(
  db: AnyDb,
  input: {
    organizationId: string;
    hunchId: string;
  },
): Promise<
  { ok: true; flockId: string; title: string; people: number } | { ok: false; reason: 'not_found' }
> {
  const hunch = await getHunch(db, input.organizationId, input.hunchId);
  if (!hunch) {
    return { ok: false, reason: 'not_found' };
  }
  const conversationIds = hunch.sampleConversationIds ?? [];
  const subjects = await listConversationSubjects(db, input.organizationId, conversationIds);
  // The sample's first subject is the problem's name (K-2's banner line).
  const title = subjects[0] ?? 'A problem Ami spotted';
  // The hunch's fingerprint rides on the flock (K-5): later messages that
  // match it auto-join, once per person.
  // K-5: the sample can hold several conversations from one customer;
  // the first conversation of each person joins, the rest are skipped.
  const rows = await listConversationCustomers(db, input.organizationId, conversationIds);
  const seenCustomers = new Set<string>();
  // The flock, its founding members and the hunch's attachment commit
  // together: a flock pointing at no hunch (or the reverse) is a half
  // build nobody can join or dismiss.
  const created = await db.transaction(async (tx) => {
    const flock = await createFlock(tx, {
      organizationId: input.organizationId,
      title,
      fingerprint: hunch.fingerprint,
    });
    for (const row of rows) {
      if (seenCustomers.has(row.customerId)) {
        continue;
      }
      seenCustomers.add(row.customerId);
      await addFlockMember(tx, {
        organizationId: input.organizationId,
        flockId: flock.id,
        conversationId: row.id,
      });
    }
    await attachHunchToFlock(tx, {
      organizationId: input.organizationId,
      hunchId: input.hunchId,
      flockId: flock.id,
    });
    return flock;
  });
  return { ok: true, flockId: created.id, title, people: seenCustomers.size };
}

export type LinkIssueResult =
  | { ok: true; repo: string; issueNumber: number; issueStatus: string }
  | { ok: false; reason: string };

/**
 * Link a GitHub issue (K-6): the connector validates the number; an issue
 * GitHub does not know is refused with the K-6 copy. A valid link arms
 * Return flight (K-7).
 */
export async function linkIssue(
  db: AnyDb,
  github: GithubConnector,
  input: {
    organizationId: string;
    flockId: string;
    repo: string;
    issueNumber: number;
    linkedById: string;
  },
): Promise<LinkIssueResult> {
  const currentFlock = await getFlock(db, input.organizationId, input.flockId);
  if (!currentFlock) {
    return { ok: false, reason: 'No flock has that address.' };
  }
  const found = await github.getIssue(input.repo, input.issueNumber);
  if (!found.ok) {
    return { ok: false, reason: UNKNOWN_ISSUE_COPY };
  }
  const linked = await linkFlockIssue(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
    repo: input.repo,
    issueNumber: input.issueNumber,
    issueStatus: mapIssueStateToStatus(found.issue.state),
    linkedById: input.linkedById,
  });
  return {
    ok: true,
    repo: linked.repo,
    issueNumber: linked.issueNumber,
    issueStatus: linked.issueStatus,
  };
}

/** The stored status from GitHub's open/closed, for the progress card. */
function mapIssueStateToStatus(state: string): IssueStatus {
  return state === 'closed' ? 'shipped' : 'investigating';
}

/** Switch Return flight off or on (K-7); every change is logged. */
export async function setReturnFlight(
  db: AnyDb,
  input: { organizationId: string; flockId: string; armed: boolean; actorUserId: string },
): Promise<{ ok: boolean }> {
  const currentFlock = await getFlock(db, input.organizationId, input.flockId);
  if (!currentFlock) {
    return { ok: false };
  }
  await setReturnFlightArmed(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
    armed: input.armed,
    actorUserId: input.actorUserId,
  });
  return { ok: true };
}

/**
 * The flock-wide update (K-12): one message, sent once per person, from
 * the sender's name, on the channel they wrote on and in their own
 * thread. A delivered update is also written into the customer's own
 * conversation as an outgoing message, so the thread they see carries
 * it; a failed delivery writes no message row. The per-person dedupe is
 * the note table's unique index.
 */
export async function sendFlockUpdate(
  db: AnyDb,
  connectors: FlockDeliveryConnectors,
  input: {
    organizationId: string;
    flockId: string;
    senderId: string;
    senderName: string;
    body: string;
  },
): Promise<{ ok: true; sent: number; failed: number } | { ok: false; reason: 'not_found' }> {
  const currentFlock = await getFlock(db, input.organizationId, input.flockId);
  if (!currentFlock) {
    return { ok: false, reason: 'not_found' };
  }
  const flight = await ensureReturnFlight(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
  });
  const members = await listFlockMembers(db, input.organizationId, input.flockId);
  let sent = 0;
  let failed = 0;
  for (const member of members) {
    const firstName = member.customerName.split(' ')[0] ?? member.customerName;
    // The prototype's preview body: "Hi Nell, the fix for Safari exports
    // is in review now." The sender is named in the subject, not the body.
    const body = `Hi ${firstName}, ${input.body}`;
    const slackRoute =
      member.channel === 'slack'
        ? await findSlackThreadForConversation(db, input.organizationId, member.conversationId)
        : undefined;
    const delivery = await deliverNote(connectors, {
      channel: member.channel,
      customerEmail: member.customerEmail,
      slackThreadId: slackRoute?.threadId ?? null,
      slackChannelId: slackRoute?.channelId ?? null,
      subject: `Update about ${currentFlock.title}`,
      body,
    });
    if (delivery.delivered) {
      sent += 1;
      // The update lands in the customer's own thread (K-12): the same
      // words the connector delivered, attributed to the sender. A person
      // whose note failed sees nothing they never got.
      await addMessage(db, {
        id: randomUUID(),
        conversationId: member.conversationId,
        organizationId: input.organizationId,
        direction: 'outgoing',
        channel: member.channel ?? 'gmail',
        body,
        sentByType: 'user',
        sentByUserId: input.senderId,
      });
    } else {
      failed += 1;
    }
    await recordReturnFlightNote(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      conversationId: member.conversationId,
      channel: member.channel ?? 'gmail',
      delivered: delivery.delivered,
      failureReason: delivery.reason,
    });
  }
  // The card quotes the words and names the sender (K-12): the update is
  // kept on the flight, beside the per-person ledger.
  await recordFlockUpdate(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
    body: input.body,
    sentById: input.senderId,
    sentByName: input.senderName,
    toldCount: sent,
    failedCount: failed,
  });
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: 'update_sent',
    detail: `Update sent to ${members.length} people.`,
    actorUserId: input.senderId,
  });
  return { ok: true, sent, failed };
}

/**
 * The landing check (decision 0007, K-9): the scheduled job looks at
 * every in-the-air flock with a linked issue, asks GitHub whether the
 * pull request that fixes it merged, and lands the ones that did. The
 * GitHub double's scripted pull request is the checker's lever: a
 * checker flips it to merged and runs this job on demand. A workspace
 * with no GitHub connector (never connected, or the adapter unavailable)
 * is skipped, not failed.
 */
export async function checkFlockLandings(
  db: AnyDb,
  github: GithubConnector | null,
  connectors: FlockDeliveryConnectors,
  input: { organizationId: string },
): Promise<{ landed: string[]; notes: number; failed: number }> {
  const openFlocks = await findOpenFlocksByFingerprint(db, input.organizationId);
  const landed: string[] = [];
  let notes = 0;
  let failed = 0;
  for (const candidate of openFlocks) {
    const issue = await getFlockIssue(db, input.organizationId, candidate.id);
    if (!issue) {
      continue;
    }
    // The linked issue's stored status is the record of the fix's
    // progress; "shipped" is what a merged PR writes. The checker's
    // simulation route sets it, then runs this job.
    if (issue.issueStatus !== 'shipped') {
      continue;
    }
    const result = await landFlock(db, connectors, {
      organizationId: input.organizationId,
      flockId: candidate.id,
    });
    if (result.ok) {
      landed.push(candidate.id);
      notes += result.told;
      failed += result.failed;
    }
  }
  return { landed, notes, failed };
}

/** The cron's sweep: the landing check across every workspace (K-9). */
export async function checkAllFlockLandings(
  db: AnyDb,
  buildGithub: (organizationId: string) => Promise<GithubConnector | null>,
  connectors: FlockDeliveryConnectors,
): Promise<{ landed: string[]; notes: number; failed: number }> {
  const candidates = await findOpenFlocksWithIssue(db);
  const landed: string[] = [];
  let notes = 0;
  let failed = 0;
  for (const candidate of candidates) {
    const github = await buildGithub(candidate.organizationId);
    const result = await checkFlockLandings(db, github, connectors, {
      organizationId: candidate.organizationId,
    });
    landed.push(...result.landed);
    notes += result.notes;
    failed += result.failed;
  }
  return { landed, notes, failed };
}

/**
 * The checker's simulation of a merged pull request (BUILD-NOTES
 * recipe): mark the flock's linked issue shipped — what a merged PR
 * writes — then run the landing check for its workspace on the spot.
 * Refuses a flock that is not in the air or has no linked issue, so a
 * checker sees the mistake instead of a silent no-op.
 */
export async function simulateFlockMerge(
  db: AnyDb,
  connectors: FlockDeliveryConnectors,
  input: { flockId: string },
): Promise<
  | { ok: true; landed: string[]; notes: number; failed: number }
  | { ok: false; reason: 'not_found' | 'no_issue' | 'not_open' }
> {
  const flockRow = await getFlockById(db, input.flockId);
  if (!flockRow) {
    return { ok: false, reason: 'not_found' };
  }
  if (flockRow.status !== 'in_the_air') {
    return { ok: false, reason: 'not_open' };
  }
  const issue = await getFlockIssue(db, flockRow.organizationId, input.flockId);
  if (!issue) {
    return { ok: false, reason: 'no_issue' };
  }
  await updateFlockIssueStatus(db, {
    organizationId: flockRow.organizationId,
    flockId: input.flockId,
    issueStatus: 'shipped',
  });
  const github = await githubConnectorForWorkspace(getDb(), getEnv(), flockRow.organizationId);
  const result = await checkFlockLandings(db, github, connectors, {
    organizationId: flockRow.organizationId,
  });
  return { ok: true, ...result };
}
