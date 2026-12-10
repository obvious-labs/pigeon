/**
 * The published changelog entries, newest first (P-4). One entry per
 * user-visible feature, dated the day it shipped; new entries are added here
 * at the top when they ship. The page reads nothing else, so the changelog is
 * the same signed in or out and nobody can edit it from the app.
 */
import type { ScreenView } from './_components/Screen';

/** A part of the real interface that shows the change (see Screen). */
interface ChangelogScreen {
  src: string;
  label: string;
  view: ScreenView;
  frameHeight?: number;
}

export interface ChangelogEntry {
  date: string;
  label: 'New' | 'Fixed';
  heading: string;
  text: string;
  screen?: ChangelogScreen;
}

export const CHANGELOG_ENTRIES: ReadonlyArray<ChangelogEntry> = [
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Deploy your own Pigeon to Vercel in one click',
    text: 'The Deploy with Vercel button clones Pigeon into your GitHub account, creates a Neon Postgres database, and runs the migrations in the build. It asks for three values and nothing else, and it fits the free Hobby plan: sends go out when a message arrives, and one daily cron catches up on the rest.',
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Ami works without an AI key',
    text: 'On Vercel, Ami reaches its model through the AI Gateway using the project’s own identity, so a fresh deployment sorts and drafts from the first message. Add your own gateway key any time to pick the model and lift the limits.',
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Return flight leaves when the fix merges',
    text: 'Link a flock to a GitHub issue and Pigeon watches for the pull request that fixes it. When it merges, the flock lands, everyone who reported the problem hears about it, and the issue gets one comment saying who was told.',
    screen: {
      src: '/site/ui/return-flight.html',
      label:
        'A flock’s linked GitHub issue, from Reported through Fix in review to Shipped when pull request 461 merged. Below it, Return flight: sent, all 14 people were told.',
      view: { x: 882, y: 146, w: 380, h: 542 },
    },
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Drafts that know the customer’s billing',
    text: 'With Stripe connected, Ami reads the customer’s real charges and subscription while it drafts, so a billing reply quotes the amount and the date instead of asking for them. A refund Ami proposes is made before the reply that mentions it goes out.',
    screen: {
      src: '/site/ui/inbox.html',
      label:
        'What Ami checked for a double charge: two $58.00 charges in Stripe, the refund policy in Notion, and the customer’s history. Below it, Ami’s draft reply with a refund, waiting for Approve and send.',
      view: { x: 564, y: 296, w: 444, h: 672 },
      frameHeight: 1200,
    },
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Pointers from your Notion pages',
    text: 'Connect Notion and Ami works from the titles of your synced pages when it drafts a how-to reply, and the draft points you to the page to read next. Ami never reads page contents.',
    screen: {
      src: '/site/ui/connector-notion.html',
      label:
        'The Notion connector: 142 pages synced, read only. Ami sees the titles of the pages you share with Pigeon, and Pigeon changes nothing in Notion.',
      view: { x: 381, y: 194, w: 518, h: 411 },
    },
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'Slack channels route to the right pigeonhole',
    text: 'Connecting Slack now maps your workspace’s real channels, so a message in a customer channel lands in the inbox like any other conversation.',
  },
  {
    date: '2026-12-10',
    label: 'New',
    heading: 'The docs are on the site',
    text: 'Getting started, architecture, self-hosting and the connector guide now live at /docs, generated from the same files as the repository, with commands you can copy in one click.',
  },
  {
    date: '2026-12-10',
    label: 'Fixed',
    heading: 'Every clock reads in your time zone',
    text: 'Ami’s activity log and the flock charts showed times in the server’s zone. They now follow the zone of the person reading them.',
  },
  {
    date: '2026-12-10',
    label: 'Fixed',
    heading: 'Chat visitors get an answer after a person steps in',
    text: 'When a teammate replied in a chat and the visitor wrote back, the follow-up could sit unanswered. Ami now picks the thread back up, or holds it for the person, and says which.',
    screen: {
      src: '/site/ui/chat-widget.html',
      label:
        'The chat widget on a customer’s site. A visitor asks how to get started, Ami is writing, and Talk to a person is one tap away.',
      view: { x: 864, y: 80, w: 400, h: 640 },
    },
  },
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
    screen: {
      src: '/site/ui/handoff.html',
      label:
        'The Needs a human queue. Each row carries the reason Ami stepped back: Contract question, Upset twice, Legal and security.',
      view: { x: 232, y: 0, w: 320, h: 532 },
    },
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
