import type { MarkerKind } from '@/../design/system/components/Marker';

/**
 * The signed-in shell's navigation, with the exact counts the prototypes
 * draw (Q-6's demo numbers are load-bearing: BUILD-NOTES "Learned").
 * Feature PRs replace these static counts with live data.
 */

export interface Pigeonhole {
  name: string;
  slug: string;
  openCount: number;
  marker: MarkerKind;
}

export interface NavView {
  name: string;
  href: string;
  label: string;
  count: string;
}

export const NAV_VIEWS: NavView[] = [
  { name: 'Inbox', href: '/inbox/all', label: 'Inbox, 61 open', count: '61' },
  { name: 'Flocks', href: '/flocks', label: 'Flocks, 3 in the air', count: '3' },
  { name: 'Ami', href: '/ami', label: 'Ami, 6 drafts', count: '6 drafts' },
  {
    name: 'Connectors',
    href: '/connectors',
    label: 'Connectors, 6 of 6 connected',
    count: '6 of 6',
  },
];

export const PIGEONHOLES: Pigeonhole[] = [
  { name: 'Bug', slug: 'bug', openCount: 12, marker: 'bug' },
  { name: 'Billing', slug: 'billing', openCount: 7, marker: 'billing' },
  { name: 'How-to', slug: 'how-to', openCount: 23, marker: 'how-to' },
  { name: 'Feature request', slug: 'feature-request', openCount: 9, marker: 'feature-request' },
  { name: 'Urgent', slug: 'urgent', openCount: 2, marker: 'urgent' },
  { name: 'Needs a human', slug: 'needs-a-human', openCount: 3, marker: 'needs-a-human' },
  { name: 'Kind words', slug: 'kind-words', openCount: 5, marker: 'kind-words' },
  { name: 'Shooed', slug: 'shooed', openCount: 64, marker: 'shooed' },
];

/** The one current pigeonhole per route; /inbox/all highlights none of them. */
export function currentPigeonholeSlug(pathname: string): string | undefined {
  if (!pathname.startsWith('/inbox/')) return undefined;
  const slug = pathname.slice('/inbox/'.length);
  return PIGEONHOLES.some((hole) => hole.slug === slug) ? slug : undefined;
}

/**
 * The marker color a hole keeps everywhere (STORYBOOK.md rule). The eight
 * built-ins keep the prototypes' colors; anything else is the custom marker.
 */
export function markerForSlug(slug: string): MarkerKind {
  return PIGEONHOLES.find((hole) => hole.slug === slug)?.marker ?? 'custom';
}
