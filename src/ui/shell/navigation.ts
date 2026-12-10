import type { MarkerKind } from '@design/components/Marker';

/**
 * The signed-in shell's navigation, with the exact counts the prototypes
 * draw (Q-6's demo numbers are load-bearing: docs/build-lessons.md). These
 * static values are the previews-only fallback: the app layout always
 * passes the workspace's live counts (W-13, W-63), which replace them.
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
  count: string;
}

/**
 * The live workspace data the shell renders instead of the demo numbers
 * (W-13, W-63). The app layout always passes it; only the design-system's
 * shell previews render without it and so fall back to the demo values.
 */
export interface ShellSidebarCounts {
  /** Open conversations in the whole workspace (the Inbox view's count). */
  inboxOpen: number;
  holes: { id: string; name: string; slug: string; open: number; amiMayDraft: boolean }[];
  flocksInAir: number;
  amiDrafts: number;
  connectorsConnected: number;
  connectorsTotal: number;
  /** Replies Ami sent by itself during the current UTC day. */
  amiAnsweredToday: number;
  /** Whether "Pause Ami" is on (W-43): the status line shows "Ami is paused". */
  amiPaused: boolean;
  /**
   * Day one (woc_empty1, woc_empty2): the workspace has never held a
   * conversation. The sidebar reads "Ami is ready" instead of zero counts,
   * and a hole that just caught its first mail reads "N new". Absent in
   * previews, which keep the demo numbers.
   */
  firstDay?: boolean;
}

/** A view's live visible count badge (W-63). The link's accessible name is
 * its own words (WCAG 2.5.3), so no label words are composed here. */
export interface LiveViewMeta {
  count: string;
}

function draftsWords(n: number): string {
  return `${n} ${n === 1 ? 'draft' : 'drafts'}`;
}

/**
 * One view's words drawn from the workspace's own counts (W-63). Unknown
 * names return null and keep the prototype's static words.
 */
export function liveView(name: string, counts: ShellSidebarCounts): LiveViewMeta | null {
  switch (name) {
    case 'Inbox':
      return { count: String(counts.inboxOpen) };
    case 'Flocks':
      return { count: String(counts.flocksInAir) };
    case 'Ami':
      return { count: draftsWords(counts.amiDrafts) };
    case 'Connectors': {
      return { count: `${counts.connectorsConnected} of ${counts.connectorsTotal}` };
    }
    default:
      return null;
  }
}

/** The Ami status line's detail, from the workspace's own counts (W-63). */
export function amiStatusDetail(counts: ShellSidebarCounts): string {
  const drafts = counts.amiDrafts;
  const waits = drafts === 1 ? 'draft waits' : 'drafts wait';
  return `${counts.amiAnsweredToday} answered alone today. ${drafts} ${waits} for you.`;
}

/** The Ami status line before the first message (woc_empty2). */
export const AMI_READY_TITLE = 'Ami is ready';

/** The Ami status line's detail on day one, before the first message. */
export const AMI_READY_DETAIL = 'On duty now. When the first message lands, Ami sorts it.';

/**
 * A hole's visible sidebar count (woc_empty1, woc_empty2). A hole with
 * open mail reads its number; an empty hole reads "No mail yet" instead
 * of a broken zero; and on day one a hole that just caught its first
 * mail reads "N new", the cue to go look. Bare "0" never shows.
 */
export function holeCountWords(open: number, firstDay: boolean | undefined): string {
  if (open === 0) {
    return 'No mail yet';
  }
  if (firstDay) {
    return `${open} new`;
  }
  return String(open);
}

/**
 * The Ami status line when the open hole pauses Ami (T5 anomaly a): the
 * same words as AMI_COPY.sidebarPausedNote — duplicated because the ui
 * layer imports no other layer, not because the meanings differ.
 */
export function sidebarAmiPaused(holeName: string): string {
  return `Paused in ${holeName}.`;
}

export const NAV_VIEWS: NavView[] = [
  { name: 'Inbox', href: '/inbox/all', count: '61' },
  { name: 'Flocks', href: '/flocks', count: '3' },
  { name: 'Ami', href: '/ami', count: '6 drafts' },
  { name: 'Connectors', href: '/connectors', count: '6 of 6' },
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
