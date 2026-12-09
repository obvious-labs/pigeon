/**
 * The flocks screens' words, exactly as the flock prototype writes them
 * (K-1 to K-12, Q-5: American English, no em dashes, none of the words
 * the product never uses). Every string a flocks screen or email shows
 * lives here, so a copy change is one place.
 */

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

/** After "Make it a flock" (the prototype's flocks-hunch-made state). */
export function flockMadeNotice(title: string, people: number): string {
  return `Flock made: "${title}", with ${people} people. It's in the air below.`;
}

/** The list card's issue chips (K-1). */
export const NO_ISSUE_YET_CHIP = 'No issue yet';

/** The detail page's Return flight card (K-7, K-8). */
export function returnFlightArmedWords(issueNumber: number, people: number): string {
  return `Armed. The moment #${issueNumber} ships, all ${people} people get a personal note. Nobody has to remember.`;
}
export const RETURN_FLIGHT_OFF_WORDS =
  'Return flight is off. When the fix ships, the flock lands and nothing is sent.';
export const RETURN_FLIGHT_SWITCH_ON = 'Switch on';
export const RETURN_FLIGHT_SWITCH_OFF = 'Switch off';
export const RETURN_FLIGHT_PREVIEW_LABEL = 'Preview';
export const RETURN_FLIGHT_LOG_LABEL = 'Change log';

/** The no-issue flock's Return flight card (K-7). */
export const RETURN_FLIGHT_NO_ISSUE_WORDS =
  'Link an issue and Return flight arms itself. When the fix ships, everyone in the flock gets a personal note.';

/** The landed Return flight card (K-9, K-11). */
export function returnFlightLandedWords(issueNumber: number, told: number): string {
  return `Sent. All ${told} people were told when #${issueNumber} shipped.`;
}
export function returnFlightPartialWords(issueNumber: number, told: number, total: number): string {
  return `Sent when #${issueNumber} shipped. ${told} of ${total} people were told. ${total - told} of ${total} notes weren't delivered.`;
}
export function returnFlightLandedSilentWords(issueNumber: number): string {
  return `The flock landed when #${issueNumber} shipped. Return flight was off, so nobody was sent a note.`;
}
export function partialRetryLine(name: string, reason: string): string {
  return `${name}: ${reason}`;
}
/** The partial card's retry affordance (K-11). */
export const RETRY_MISSED_NOTES_LABEL = 'Send once to the people who were not told:';

/** The linked issue card (K-4, K-6). */
export const LINK_AN_ISSUE_LABEL = 'Link an issue';
export const LINKED_ISSUE_HEADING = 'Linked issue';
export const NO_ISSUE_LINKED = 'No issue linked.';
/** The refusal when GitHub does not know the number (K-6), the double's copy. */
export const UNKNOWN_ISSUE_COPY = 'No issue has that number. Check it in GitHub, like #212.';

/** The issue's progress labels, from the statuses the seed stores. */
export const ISSUE_STATUS_LABELS: Record<string, string> = {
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
export function updateSentNotice(people: number): string {
  return `Update sent to ${people} people.`;
}

/** The detail page's section labels (K-4). */
export const WHO_IS_IN_LABEL = "Who's in the flock";
export const PEOPLE_IN_THIS_FLOCK = 'people in this flock';
export const ARRIVALS_LABEL = 'Arrivals this week';
export const OTHER_FLOCKS_LABEL = 'Other flocks';
export const NEWEST_FIRST_LABEL = 'Newest first';

/** The Return flight email's subject line (K-9), from the prototype. */
export function returnFlightEmailSubject(flockTitle: string): string {
  return `The ${flockTitle.toLowerCase()} bug you reported is fixed`;
}
