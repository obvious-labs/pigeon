/**
 * The published changelog entries, newest first (P-4). One entry per
 * user-visible feature, dated the day it shipped; new entries are added here
 * at the top when they ship. The page reads nothing else, so the changelog is
 * the same signed in or out and nobody can edit it from the app.
 */
export interface ChangelogEntry {
  date: string;
  label: 'New' | 'Fixed';
  heading: string;
  text: string;
}

export const CHANGELOG_ENTRIES: ReadonlyArray<ChangelogEntry> = [
  // TODO(open-source): set this entry's date to the launch day.
  {
    date: '2026-12-09',
    label: 'New',
    heading: 'Pigeon is open source',
    text: 'Every line of Pigeon is now public. Use it hosted and free, with 100 conversations a month on us and unlimited with your own AI key, or deploy it to your own Vercel account. Read the code, file an issue, or build a connector.',
  },
  {
    date: '2026-12-08',
    label: 'New',
    heading: 'Find any conversation, and keep the queue in order',
    text: "The inbox has its working core: conversations queue up in order, filters narrow them down, and Find reaches every message in your workspace. Snooze a conversation, hand it to a teammate, or close it when it's done.",
  },
  {
    date: '2026-12-08',
    label: 'Fixed',
    heading: 'Each Needs a human row says why it stopped',
    text: 'When a conversation in the Needs a human queue shows a reason chip, the chip stays with its row instead of drifting onto the line below it.',
  },
  {
    date: '2026-12-08',
    label: 'New',
    heading: 'Reset the demo, load it again',
    text: 'The Bird Seed demo workspace now loads with its people, conversations and counts in place, and you can reset it to that exact state any time. Perfect for trying Pigeon on realistic mail without touching your own.',
  },
  {
    date: '2026-12-08',
    label: 'New',
    heading: 'A public site, with this changelog',
    text: "Pigeon's website is up: what the product does, how much it costs, and this changelog. The terms and privacy pages are here too, written the way a support lead or an engineer would want to read them.",
  },
  {
    date: '2026-12-08',
    label: 'New',
    heading: 'The app works on your desk and in your hand',
    text: 'The signed-in frame adapts to every width: on a desktop the sidebar carries your queues and pigeonholes; on a phone a top bar and a bottom bar take their place, with Find and the menu one tap away.',
  },
  {
    date: '2026-12-08',
    label: 'New',
    heading: 'The ground it all stands on',
    text: "The first version of Pigeon's codebase is live behind checks that run on every change, so what you use tomorrow is as solid as what you use today.",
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
