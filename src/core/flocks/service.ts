/**
 * The flocks domain's shared face (track 11): the intake-time auto-join
 * (K-5), the GitHub issue link (K-6) and the Return flight switch (K-7)
 * live here; the landing flow, the hunches and the flock-wide update live
 * in their own modules (split per the audit's oversized-modules table) and
 * are re-exported, so `@/core/flocks/service` stays the domain's one
 * import site.
 */
import {
  addFlockMember,
  customerIsFlockMember,
  findOpenFlocksByFingerprint,
  getFlock,
  getFlockMembership,
  linkFlockIssue,
  setReturnFlightArmed,
} from '@/data-access/flocks';
import { getConversation } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import { isWidgetStarterTap } from '@/core/conversations/widget-starters';
import { fingerprintsMatch, fingerprintFromText } from './fingerprint';
import { unreachableRepoWords, UNKNOWN_ISSUE_COPY } from './copy';
import type { GithubConnector } from '@/integrations/github/types';
import type { IssueStatus } from '@/core/shared/enums';

/**
 * Auto-join (K-5): a new message about a problem that already has a flock
 * in the air adds that conversation to it, once per person. Returns the
 * flock the conversation joined, or undefined. Called from the intake
 * paths after a conversation is created or receives a message.
 */
export async function autoJoinFlock(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; messageText: string; channel: string },
): Promise<{ flockId: string } | undefined> {
  // A suggested-starter tap is not a customer-written message (the
  // retest's first rule): it never reinforces a flock. Only a chat
  // message can be a tap — the starters are the widget's own words — so
  // the same sentence typed into an email still counts as written.
  if (input.channel === 'chat' && isWidgetStarterTap(input.messageText)) {
    return undefined;
  }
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
    // GH-1 (todo_OYwI6hF9): the two refusals are different sentences. When
    // the REAL adapter's repo probe 404'd, the repository is the problem —
    // say so and point at the Connectors page. A reachable repo with a
    // wrong number keeps the K-6 copy. The emulated double never sets the
    // flag, so the demo draw keeps its exact K-6 behavior.
    return {
      ok: false,
      reason: found.repoUnreachable ? unreachableRepoWords(input.repo) : UNKNOWN_ISSUE_COPY,
    };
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

export {
  landFlock,
  commentOnLandedIssue,
  retryMissedReturnFlightNotes,
  checkFlockLandings,
  checkAllFlockLandings,
  simulateFlockMerge,
} from './landings';
export type { FlockDeliveryConnectors } from './landings';
export {
  raiseHunch,
  clusterHunches,
  dismissHunchForever,
  makeFlockFromHunch,
  firstRenderableHunch,
  hunchSampleIsAllKnownIdentities,
} from './hunches';
export { sendFlockUpdate } from './updates';
