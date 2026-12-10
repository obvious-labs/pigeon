/**
 * The flocks screens' words, exactly as the flock prototype writes them
 * (K-1 to K-12, Q-5: American English, no em dashes, none of the words
 * the product never uses). Every string a flocks screen or email shows
 * lives here, so a copy change is one place.
 */

import { sameUtcDay } from '@/core/shared/dates';

/** The list page's two sections (K-1). */
export const IN_THE_AIR_LABEL = 'In the air';
export const LANDED_THIS_MONTH_LABEL = 'Landed this month';
export const FLOCKS_LEAD = 'Ranked by how many people each problem is hurting right now.';

/** The hunch banner (K-2). The counts are filled in at render time. */
export function hunchBannerHeadline(sampleSize: number): string {
  return `Ami has a hunch: ${sampleSize} messages since this morning look like the same problem.`;
}
export const HUNCH_MAKE_LABEL = 'Make it a flock';
export const HUNCH_DISMISS_LABEL = 'Not related';
export function hunchDismissedNotice(sampleSize: number): string {
  return `Dismissed. The ${sampleSize} messages stay separate.`;
}
/** Ami never raises that hunch again (K-2); the words say so once. */
export const HUNCH_DISMISSED_FOREVER = 'Ami will not raise this hunch again.';

/**
 * The refusal when a hunch stands on starter taps alone (the Dec 10
 * retest's third rule): a tapped starter is the chat widget's own words,
 * not a written problem, so there is no flock to make. Q-5: the sentence
 * names the reason, in the banner's own voice, no banned words.
 */
export const HUNCH_STARTERS_ONLY_REFUSAL =
  'Not made. The messages in this hunch are all tapped starters, the chat widget’s own words, not written problems. Starters are not evidence of a problem, so there is no flock to make.';

/**
 * The hunch banner's second line (K-2). "Teams" names the senders only
 * when every counted message came from a known, connected identity —
 * email, Slack, a signed-in customer. Anonymous chat visitors are never
 * called teams (the Dec 10 retest's second rule): the neutral word
 * "visitors" covers every other sample.
 */
export function hunchBannerLine(
  sampleSize: number,
  subject: string,
  allKnownIdentities: boolean,
): string {
  const who = allKnownIdentities ? 'different teams' : 'different visitors';
  return `"${subject}" from ${sampleSize} ${who}.`;
}

/** After "Make it a flock" (the prototype's flocks-hunch-made state). */
export function flockMadeNotice(title: string, people: number): string {
  return `Flock made: "${title}", with ${people} people. It’s in the air below.`;
}

/** The list card's issue chips (K-1). */
export const NO_ISSUE_YET_CHIP = 'No issue yet';
/** The list card's affordance into the detail page (K-1). */
export const OPEN_FLOCK_LABEL = 'Open flock';
export function openFlockAria(title: string): string {
  return `Open flock: ${title}`;
}
/** The list card's meta line for a flock with no issue (K-1). */
export const NO_ISSUE_META = 'Steady trickle. Nobody has decided whether to build it.';
/** The trend bars' label (K-1). */
export function trendAria(word: string): string {
  return `Trend over four days: ${word}`;
}

/** The detail page's Return flight card (K-7, K-8). */
export function returnFlightArmedWords(issueNumber: number, people: number): string {
  return `Armed. The moment #${issueNumber} ships, all ${people} people get a personal note. Nobody has to remember.`;
}
export const RETURN_FLIGHT_OFF_WORDS =
  'Off. When the fix ships, the flock lands and nothing is sent. The people in this flock will not hear about the fix unless someone writes to them.';
export const RETURN_FLIGHT_SWITCH_ON = 'Switch on';
export const RETURN_FLIGHT_SWITCH_OFF = 'Switch off';
export const RETURN_FLIGHT_PREVIEW_LABEL = 'Preview';
/**
 * The disarmed card's line (the prototype's flock-return-flight-off state):
 * who switched it off and when, then how to arm it again.
 */
export function returnFlightDisarmedLine(actorName: string, at: Date, now: Date): string {
  const sameDay = sameUtcDay(at, now);
  const atWords = sameDay
    ? `today at ${at.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
      })}`
    : at.toLocaleDateString('en-US', { timeZone: 'UTC' });
  return `Switched off by ${actorName}, ${atWords}. Switch it on to arm it again.`;
}

/** The prototype's "Show the other N" quiet button (K-4). */
export function showOtherLabel(count: number): string {
  return `Show the other ${count}`;
}
/** The prototype's "Try the missed notes again" heading (K-11). */
export const RETRY_MISSED_HEADING = 'Try the missed notes again';
export const RETRY_MISSED_NOTES_LABEL = 'Write to just these';

/** The no-issue flock's Return flight card (K-7). */
export const RETURN_FLIGHT_NO_ISSUE_WORDS =
  'Link an issue and Return flight arms itself. When the fix ships, everyone in the flock gets a personal note.';

/** The landed Return flight card (K-9, K-11). */
export function returnFlightLandedWords(issueNumber: number, told: number): string {
  return `Sent. All ${told} people were told when #${issueNumber} shipped.`;
}
export function returnFlightPartialWords(issueNumber: number, told: number, total: number): string {
  return `Sent when #${issueNumber} shipped. ${told} of ${total} people were told. ${total - told} of ${total} notes weren’t delivered.`;
}
export function returnFlightLandedSilentWords(issueNumber: number): string {
  return `The flock landed when #${issueNumber} shipped. Return flight was off, so nobody was sent a note.`;
}
export function partialRetryLine(name: string, reason: string): string {
  return `${name}: ${reason}`;
}

/** The linked issue card (K-4, K-6). */
export const LINK_AN_ISSUE_LABEL = 'Link an issue';
export const LINKED_ISSUE_HEADING = 'Linked issue';
export const NO_ISSUE_LINKED = 'No issue linked.';
/** The refusal when GitHub does not know the number (K-6), the double's copy. */
export const UNKNOWN_ISSUE_COPY = 'No issue has that number. Check it in GitHub, like #212.';

/**
 * The refusal when the repository itself does not resolve (GH-1,
 * todo_OYwI6hF9): GitHub 404'd the repo probe, so the number was never the
 * problem. Q-5: American English, the curly apostrophe, no em dashes.
 */
export function unreachableRepoWords(repo: string): string {
  return `Pigeon can’t reach ${repo}. Reconnect GitHub on the Connectors page.`;
}

/** The refusal when the form is submitted with no repository named (GH-1). */
export const EMPTY_REPO_COPY = 'Name a repository first, like owner/repo.';

/** The repository the emulated double serves (the demo draw, K-6). */
export const EMULATED_GITHUB_REPO = 'birdseed/app';

/** The issue's progress labels, from the statuses the seed stores. */
const ISSUE_STATUS_LABELS: Record<string, string> = {
  investigating: 'Investigating',
  in_review: 'Fix in review',
  shipped: 'Shipped',
};
export function issueStatusLabel(status: string): string {
  return ISSUE_STATUS_LABELS[status] ?? status;
}

/** The update composer (K-12). */
export const WRITE_UPDATE_LABEL = 'Write an update to all';
export const SAID_SO_FAR_HEADING = 'Said to the flock so far';
export const SAID_SO_FAR_EMPTY = 'No update yet';
export const SAID_SO_FAR_EXPLAINER =
  'An update goes to every person in this flock, in the conversation they started.';
function updateSentNotice(people: number): string {
  return `Update sent to ${people} people.`;
}

/**
 * The words for a failed update (woc_er7 defect 2): what happened, that
 * nothing was sent, and the one thing to do. Never a count, never a claim
 * a send that did not happen.
 */
export const UPDATE_NOT_SENT_WORDS =
  'The update did not go out. No one was told. Try writing it again.';

/**
 * The notice after an update send: the count when notes went out, the
 * honest failure words when none did, and the missing count when only
 * some did.
 */
export function updateResultWords(sent: number, failed: number): string {
  if (sent === 0) {
    return UPDATE_NOT_SENT_WORDS;
  }
  if (failed === 0) {
    return updateSentNotice(sent);
  }
  return `${updateSentNotice(sent)} ${failed} ${failed === 1 ? 'note' : 'notes'} ${failed === 1 ? 'wasn’t' : 'weren’t'} delivered.`;
}

/** The detail page's section labels (K-4). */
export const WHO_IS_IN_LABEL = 'Who’s in the flock';
export const PEOPLE_IN_THIS_FLOCK = 'people in this flock';
export const ARRIVALS_LABEL = 'Arrivals this week';
export const OTHER_FLOCKS_LABEL = 'Other flocks';
export const NEWEST_FIRST_LABEL = 'Newest first';

/** The Return flight email's subject line (K-9), from the prototype. */
export function returnFlightEmailSubject(flockTitle: string): string {
  return `The ${flockTitle.toLowerCase()} bug you reported is fixed`;
}

/**
 * The landing comment Pigeon posts on the linked GitHub issue when the
 * flock lands (W-56a, decision D-3). Drafted for the build owner's
 * approval (D-4) — nothing on GitHub or on screen shows different words.
 */
export function landingCommentBody(people: number): string {
  return `The fix for this shipped a few minutes ago. ${people} ${
    people === 1 ? 'person' : 'people'
  } had written in about it, and each one has been told personally.`;
}

/** The Return flight log's lines for the landing comment (W-56a, K-11). */
export function landingCommentPendingLine(issueNumber: number): string {
  return `Pigeon is commenting on #${issueNumber} to say the fix shipped.`;
}
export function landingCommentSentLine(issueNumber: number): string {
  return `Pigeon commented on #${issueNumber} to say the fix shipped.`;
}
export function landingCommentMissedLine(issueNumber: number, reason: string): string {
  return `Pigeon could not comment on #${issueNumber}: ${reason} The flock is landed, but the issue does not say so yet.`;
}

/**
 * The linked-issue card's pull-request meta line and chip (W-56b,
 * decision D-4): composed from the existing chip and link patterns, no
 * new components. Drafted for the build owner's approval.
 */
export const MERGED_CHIP_LABEL = 'Merged';
export function pullRequestOpenLine(prNumber: number): string {
  return `Pull request #${prNumber} is open on the fix.`;
}
export function pullRequestMergedLine(prNumber: number): string {
  return `Pull request #${prNumber} merged.`;
}
export function pullRequestClosedLine(prNumber: number): string {
  return `Pull request #${prNumber} was closed without merging.`;
}
export const PULL_REQUEST_LINK_LABEL = 'View it on GitHub.';
