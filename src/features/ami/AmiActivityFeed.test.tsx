/**
 * The activity feed's paging words (todo_FcBLXcfK), pinned word for word
 * (Q-5): the Show older button while pages remain, the honest end line
 * when no rows remain, and the day-one empty state when the log is empty.
 * Rendered server-side (react-dom/server) like the other UI tests — it
 * pins structure and words; the append interaction runs through the
 * server action the page passes down.
 */
// @vitest-environment happy-dom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { ActionResult } from '@/core/shared/action-result';

import { ACTIVITY_END_LINE, type AmiActivityPage } from './view';
import { AmiActivityFeed } from './AmiActivityFeed';

vi.mock('@design/components/Chip', () => ({
  Chip: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

const rows = [
  {
    id: 'row-1',
    // The checker's retest case: an entry stored 10:38 UTC.
    at: '2026-12-10T10:38:00Z',
    time: '10:38 AM',
    headline: 'Answered "How do I invite a teammate?"',
    evidence: null,
    context: null,
    chip: { words: 'Sent alone', tone: 'green' as const },
    byAmi: true,
  },
];

const noop = vi.fn((_cursor: string): Promise<ActionResult<AmiActivityPage>> =>
  Promise.resolve({ ok: true, data: { rows: [], nextCursor: null } }),
);

describe('the activity feed (todo_FcBLXcfK)', () => {
  it('offers Show older while older pages remain', () => {
    const html = renderToStaticMarkup(
      <AmiActivityFeed
        initialRows={rows}
        initialCursor="cursor-string"
        loadOlder={noop}
        timeZone="UTC"
      />,
    );
    expect(html).toContain('Show older');
    expect(html).not.toContain(ACTIVITY_END_LINE);
  });

  it('shows the honest end line when no rows remain', () => {
    const html = renderToStaticMarkup(
      <AmiActivityFeed initialRows={rows} initialCursor={null} loadOlder={noop} timeZone="UTC" />,
    );
    expect(html).toContain(ACTIVITY_END_LINE);
    expect(html).not.toContain('Show older');
  });

  it('keeps the day-one empty state for an empty log', () => {
    const html = renderToStaticMarkup(
      <AmiActivityFeed initialRows={[]} initialCursor={null} loadOlder={noop} timeZone="UTC" />,
    );
    expect(html).toContain('Nothing yet. Ami logs every step here.');
    expect(html).not.toContain('Show older');
    expect(html).not.toContain(ACTIVITY_END_LINE);
  });
});

/**
 * The deployed-runtime finding (todo_A5kNVApy): Vercel derives
 * `x-vercel-ip-timezone` from the client IP's geo lookup, so a checker or
 * customer behind a datacenter or VPN egress gets the egress's zone — the
 * independent walk's Eastern browser rendered exactly UTC-8 because its
 * egress geolocated to Oregon. The browser's own Intl zone is the person's
 * actual zone, so the feed adopts it after mount, starting from the
 * request header's zone so hydration matches the server render.
 */
describe('the feed follows the browser zone when it differs from the request header (todo_A5kNVApy)', () => {
  function renderFeed(timeZone: string) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <AmiActivityFeed
          initialRows={rows}
          initialCursor={null}
          loadOlder={noop}
          timeZone={timeZone}
        />,
      );
    });
    return {
      html: () => container.innerHTML,
      unmount() {
        act(() => root.unmount());
        container.remove();
      },
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts on the request header zone so hydration matches the server render', () => {
    const feed = renderFeed('UTC');
    try {
      expect(feed.html()).toContain('10:38 AM');
    } finally {
      feed.unmount();
    }
  });

  it('an Eastern browser behind a Pacific egress re-renders the row clock Eastern after mount', () => {
    // The checker's browser: America/New_York, while the request header
    // (from the egress IP) said America/Los_Angeles — modeled here by the
    // server zone staying UTC.
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/New_York',
    } as Intl.ResolvedDateTimeFormatOptions);
    const feed = renderFeed('UTC');
    try {
      expect(feed.html()).toContain('5:38 AM');
      expect(feed.html()).not.toContain('10:38 AM');
    } finally {
      feed.unmount();
    }
  });
});
