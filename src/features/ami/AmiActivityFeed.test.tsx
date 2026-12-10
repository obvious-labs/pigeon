/**
 * The activity feed's paging words (todo_FcBLXcfK), pinned word for word
 * (Q-5): the Show older button while pages remain, the honest end line
 * when no rows remain, and the day-one empty state when the log is empty.
 * Rendered server-side (react-dom/server) like the other UI tests — it
 * pins structure and words; the append interaction runs through the
 * server action the page passes down.
 */
import { describe, expect, it, vi } from 'vitest';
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
    time: '10:42 AM',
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
      <AmiActivityFeed initialRows={rows} initialCursor="cursor-string" loadOlder={noop} />,
    );
    expect(html).toContain('Show older');
    expect(html).not.toContain(ACTIVITY_END_LINE);
  });

  it('shows the honest end line when no rows remain', () => {
    const html = renderToStaticMarkup(
      <AmiActivityFeed initialRows={rows} initialCursor={null} loadOlder={noop} />,
    );
    expect(html).toContain(ACTIVITY_END_LINE);
    expect(html).not.toContain('Show older');
  });

  it('keeps the day-one empty state for an empty log', () => {
    const html = renderToStaticMarkup(
      <AmiActivityFeed initialRows={[]} initialCursor={null} loadOlder={noop} />,
    );
    expect(html).toContain('Nothing yet. Ami logs every step here.');
    expect(html).not.toContain('Show older');
    expect(html).not.toContain(ACTIVITY_END_LINE);
  });
});
