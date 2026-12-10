/**
 * The landing flow (K-9 to K-11): a merged pull request lands the flock
 * and one personal note per person goes out on the channel they used,
 * nobody twice — the idempotent landing, the missed-note retry, the
 * scheduled check and the checker's merge simulation. Split out of
 * service.ts per the audit's oversized-modules table; every export keeps
 * its signature.
 */
import {
  findOpenFlocksByFingerprint,
  findOpenFlocksWithIssue,
  getFlock,
  getFlockById,
  getFlockIssue,
  getReturnFlight,
  listFlockMembers,
  listReturnFlightEvents,
  listUndeliveredReturnFlightNotes,
  markFlockLanded,
  recordReturnFlightEvent,
  recordReturnFlightNote,
  recordReturnFlightNoteRetry,
  setReturnFlightOutcome,
  updateFlockIssueStatus,
} from '@/data-access/flocks';
import { findSlackThreadForConversation } from '@/data-access/slack-intake';
import { getFirstIncomingRoute } from '@/data-access/drafts';
import type { AnyDb } from '@/data-access/types';
import { CredentialDecryptionError } from '@/core/connectors/crypto';
import { githubConnectorForWorkspace } from './connectors';
import { getEnv } from '@/env';
import { AdapterFaultError } from '@/integrations/faults';
import {
  returnFlightEmailSubject,
  landingCommentBody,
  landingCommentMissedLine,
  landingCommentPendingLine,
  landingCommentSentLine,
} from './copy';
import type {
  GithubConnector,
  GithubPullRequest,
  IssueCommentResult,
} from '@/integrations/github/types';
import type { SlackConnector } from '@/integrations/slack/types';
import type { GmailConnector } from '@/integrations/gmail/types';

/**
 * The delivery seams the landing flow sends through (decision 0008). Each
 * is optional: a workspace may have only some connectors live, and a note
 * to a person whose channel has no connector is the K-11 partial case.
 * Email notes go through the workspace's Gmail connector (E-1) — the same
 * seam Ami's sends use — never through Pigeon's own sender.
 */
export interface FlockDeliveryConnectors {
  slack?: SlackConnector;
  /** Carries both Gmail-channel and chat notes: the chat widget has no
   * send method (decision 0008), so a chat note leaves the workspace's
   * own mailbox as a threadless message. */
  gmail?: GmailConnector;
}

/**
 * The connectors a landing send dispatches through: a fixed set (tests,
 * one workspace's action) or a per-organization builder (the landing cron,
 * which serves every workspace's own stored Gmail consent token — the same
 * shape the catch-all Ami dispatch uses).
 */
export type FlockDeliveryProvider =
  | FlockDeliveryConnectors
  | ((db: AnyDb, organizationId: string) => Promise<FlockDeliveryConnectors>);

/** The fixed set a test or single-workspace edge passed, or the builder's answer. */
async function deliveryFor(
  provider: FlockDeliveryProvider,
  db: AnyDb,
  organizationId: string,
): Promise<FlockDeliveryConnectors> {
  return typeof provider === 'function' ? provider(db, organizationId) : provider;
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
 * A provider that throws — the emulated fault switch (decision 0010), a
 * network drop — is a named delivery failure, not a crash: the note
 * ledger records the reason and the retry affordance can run (K-11).
 * Unknown errors are rethrown; they are bugs, not faults.
 */
function deliveryFailureReason(error: unknown): string | undefined {
  if (error instanceof AdapterFaultError) return error.message;
  throw error;
}

/** Deliver one person's note on the channel they used (K-9); shared with the flock-wide update. */
export async function deliverNote(
  connectors: FlockDeliveryProvider,
  input: {
    db: AnyDb;
    organizationId: string;
    conversationId: string;
    channel: string | null;
    customerEmail: string | null;
    slackThreadId: string | null;
    slackChannelId: string | null;
    subject: string;
    body: string;
  },
): Promise<{ delivered: boolean; reason?: string }> {
  const delivery = await deliveryFor(connectors, input.db, input.organizationId);
  switch (input.channel) {
    case 'slack': {
      if (!delivery.slack || !input.slackThreadId) {
        return { delivered: false, reason: 'the Slack thread was not found' };
      }
      let posted;
      try {
        posted = await delivery.slack.postReply({
          channelId: input.slackChannelId,
          threadId: input.slackThreadId,
          text: input.body,
        });
      } catch (error) {
        return { delivered: false, reason: deliveryFailureReason(error) };
      }
      return posted.ok
        ? { delivered: true }
        : { delivered: false, reason: 'Slack refused the reply' };
    }
    case 'gmail':
    case 'chat':
    default: {
      // E-1: the note is a reply in the customer's thread, sent through the
      // workspace's own Gmail — the seam ami/send.ts dispatches drafts
      // through — never a fresh email from Pigeon's sender. A chat
      // conversation has no Gmail thread on file, so its note is a
      // threadless message from the same mailbox.
      if (!delivery.gmail) {
        return { delivered: false, reason: 'no Gmail connector is connected' };
      }
      if (!input.customerEmail) {
        return { delivered: false, reason: 'the person left no email address' };
      }
      const threadId =
        input.channel === 'gmail'
          ? ((await getFirstIncomingRoute(input.db, input.organizationId, input.conversationId))
              .externalThreadId ?? undefined)
          : undefined;
      let sent;
      try {
        sent = await delivery.gmail.sendReply({
          threadId,
          to: input.customerEmail,
          subject: input.subject,
          text: input.body,
        });
      } catch (error) {
        return { delivered: false, reason: deliveryFailureReason(error) };
      }
      return sent.ok ? { delivered: true } : { delivered: false, reason: 'the email was refused' };
    }
  }
}

/**
 * The landing comment on the linked GitHub issue (W-56a, decision D-3):
 * the issue hears the news exactly once. The return-flight ledger is the
 * exactly-once record — the pending line is written before the send and
 * the sent line after it, so a retried run skips an issue already told.
 * A crash between send and mark-sent can still double-comment on a cold
 * retry — the caveat the decision log accepts; the db test covers it. A
 * refused or faulted comment is a named partial case in the ledger (K-11
 * convention); the landing itself still succeeds. Unknown errors are
 * rethrown — they are bugs, not faults.
 */
const LANDING_COMMENT_EVENT = 'landing_comment';
const LANDING_COMMENT_SENT_EVENT = 'landing_comment_sent';

export async function commentOnLandedIssue(
  db: AnyDb,
  github: GithubConnector,
  input: { organizationId: string; flockId: string; people: number },
): Promise<{ commented: boolean }> {
  const issue = await getFlockIssue(db, input.organizationId, input.flockId);
  if (!issue) {
    return { commented: false }; // No linked issue: nothing on GitHub to tell.
  }
  const flight = await getReturnFlight(db, input.organizationId, input.flockId);
  if (!flight) {
    return { commented: false }; // No Return flight: nowhere to keep the ledger.
  }
  const events = await listReturnFlightEvents(db, input.organizationId, flight.id);
  if (events.some((event) => event.event === LANDING_COMMENT_SENT_EVENT)) {
    return { commented: false }; // Already told, exactly once.
  }
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: LANDING_COMMENT_EVENT,
    detail: landingCommentPendingLine(issue.issueNumber),
  });
  let comment: IssueCommentResult;
  try {
    comment = await github.commentOnIssue(
      issue.repo,
      issue.issueNumber,
      landingCommentBody(input.people),
    );
  } catch (error) {
    if (!(error instanceof AdapterFaultError)) throw error;
    await recordReturnFlightEvent(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      event: LANDING_COMMENT_EVENT,
      detail: landingCommentMissedLine(issue.issueNumber, error.message),
    });
    return { commented: false };
  }
  if (!comment.ok) {
    await recordReturnFlightEvent(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      event: LANDING_COMMENT_EVENT,
      detail: landingCommentMissedLine(issue.issueNumber, comment.reason),
    });
    return { commented: false };
  }
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: LANDING_COMMENT_SENT_EVENT,
    detail: landingCommentSentLine(issue.issueNumber),
  });
  return { commented: true };
}

/**
 * Land a flock and send its Return flight notes (K-9, K-10, K-11).
 * Idempotent: the second call finds the flock already landed and changes
 * nothing, so at-least-once cron delivery never sends anybody two notes.
 * With Return flight switched off the flock lands and nothing is sent
 * (K-10). The per-person dedupe is the unique index on
 * (return_flight_id, conversation_id), so a retried run cannot double-send.
 * When the caller threads the workspace's GitHub connector in, the linked
 * issue receives the landing comment exactly once (W-56a, D-3).
 */
export async function landFlock(
  db: AnyDb,
  connectors: FlockDeliveryProvider,
  input: {
    organizationId: string;
    flockId: string;
    landedAt?: Date;
    github?: GithubConnector | null;
  },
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

  // W-56a (D-3): the linked issue hears the news immediately after the
  // landing is recorded, before anything else is sent — once per landing,
  // whether or not Return flight is armed (K-10 gates the notes, not the
  // issue), and never twice.
  if (input.github) {
    await commentOnLandedIssue(db, input.github, {
      organizationId: input.organizationId,
      flockId: input.flockId,
      people: members.length,
    });
  }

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
      db,
      organizationId: input.organizationId,
      conversationId: member.conversationId,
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
  connectors: FlockDeliveryProvider,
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
      db,
      organizationId: input.organizationId,
      conversationId: note.conversationId,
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
  connectors: FlockDeliveryProvider,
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
      // D-2, the PR-driven trigger: ask GitHub whether the pull request
      // that fixes the linked issue has merged. A missing read (no
      // connector, GitHub knows no PR, or a faulted call) skips the
      // flock this sweep — the next run asks again. A merged PR writes
      // the same shipped status the checker's simulation writes, and
      // the flock lands through the one path below.
      if (!github) {
        continue;
      }
      let fixPullRequest: GithubPullRequest | null;
      try {
        fixPullRequest = await github.findPullRequestForIssue(issue.repo, issue.issueNumber);
      } catch (error) {
        if (!(error instanceof AdapterFaultError)) throw error;
        continue; // A faulted read waits for the next sweep, like any fault.
      }
      if (!fixPullRequest || fixPullRequest.state !== 'merged') {
        continue;
      }
      await updateFlockIssueStatus(db, {
        organizationId: input.organizationId,
        flockId: candidate.id,
        issueStatus: 'shipped',
      });
    }
    const result = await landFlock(db, connectors, {
      organizationId: input.organizationId,
      flockId: candidate.id,
      github,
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
  connectors: FlockDeliveryProvider,
): Promise<{ landed: string[]; notes: number; failed: number }> {
  const candidates = await findOpenFlocksWithIssue(db);
  const landed: string[] = [];
  let notes = 0;
  let failed = 0;
  for (const candidate of candidates) {
    try {
      const github = await buildGithub(candidate.organizationId);
      const result = await checkFlockLandings(db, github, connectors, {
        organizationId: candidate.organizationId,
      });
      landed.push(...result.landed);
      notes += result.notes;
      failed += result.failed;
    } catch (error) {
      failed += 1;
      if (error instanceof CredentialDecryptionError) {
        console.error('flock landings: credential decryption failed', {
          organizationId: error.organizationId,
          kind: error.kind,
          reason: error.reason,
        });
      } else {
        console.error(
          `flock landings: workspace ${candidate.organizationId} failed; retries next cycle.`,
          error,
        );
      }
    }
  }
  return { landed, notes, failed };
}

/**
 * The checker's simulation of a merged pull request: mark the flock's
 * linked issue shipped — what a merged PR
 * writes — then run the landing check for its workspace on the spot.
 * Refuses a flock that is not in the air or has no linked issue, so a
 * checker sees the mistake instead of a silent no-op.
 */
export async function simulateFlockMerge(
  db: AnyDb,
  connectors: FlockDeliveryProvider,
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
  const github = await githubConnectorForWorkspace(db, getEnv(), flockRow.organizationId);
  const result = await checkFlockLandings(db, github, connectors, {
    organizationId: flockRow.organizationId,
  });
  return { ok: true, ...result };
}
