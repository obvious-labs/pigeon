/**
 * The published changelog entries, newest first (P-4). The prototypes are the
 * only design input and visit.html draws these six entries; new entries are
 * added here at the top when they ship. The page reads nothing else, so the
 * changelog is the same signed in or out and nobody can edit it from the app.
 */
export interface ChangelogEntry {
  date: string;
  label: 'New' | 'Fixed';
  heading: string;
  text: string;
}

export const CHANGELOG_ENTRIES: ReadonlyArray<ChangelogEntry> = [
  {
    date: '2026-11-29',
    label: 'Fixed',
    heading: 'The chat widget stays on the site that installed it',
    text: "The chat widget keeps to the host that installed it, so Pigeon's own launcher no longer appears on Pigeon's own pages. A widget you install shows up only where you pointed it.",
  },
  {
    date: '2026-11-27',
    label: 'New',
    heading: 'Sign in with Google, or make an account',
    text: 'You can now start Pigeon with a Google account, and your workspace is ready the moment you do. Email links keep working, so use whichever is faster for you.',
  },
  {
    date: '2026-11-25',
    label: 'New',
    heading: 'Flocks and Return flight',
    text: 'When several customers write in about one problem, Pigeon gathers their messages into a flock with a count and links it to the GitHub issue that tracks the fix. When the issue ships, Return flight writes back to every person in the flock.',
  },
  {
    date: '2026-11-24',
    label: 'New',
    heading: 'Connect Gmail, GitHub, Slack, Stripe and Notion',
    text: 'Gmail brings your support email in, Slack answers your shared channels, GitHub tracks the fix, and Stripe and Notion give Ami the billing facts and the pages it reads before it drafts a reply. Connect them on the Connectors screen.',
  },
  {
    date: '2026-11-23',
    label: 'New',
    heading: 'Ami sorts every message and drafts the first reply',
    text: 'Every message that lands is sorted into a pigeonhole before anyone reads it, and Ami writes the first draft from your docs, your past replies and your connected tools. You choose, pigeonhole by pigeonhole, how much it does alone.',
  },
  {
    date: '2026-11-21',
    label: 'New',
    heading: 'Pigeon is live',
    text: 'Pigeon opened at trypigeon.app today. Sign in with your email, connect a channel, and watch the first messages sort themselves. This changelog is where we say what shipped, and when.',
  },
];

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Nov 29, 2026", the exact on-screen form the prototype shows. */
export function changelogDate(isoDate: string): string {
  return DATE_FORMAT.format(new Date(`${isoDate}T00:00:00Z`));
}
