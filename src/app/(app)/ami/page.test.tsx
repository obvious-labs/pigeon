import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Ami page's edges, stubbed so prerender runs without a request scope —
// the same static-render pattern as the inbox queue page's test (D-1/D-2).
const state = vi.hoisted(() => ({
  viewerZone: null as string | null,
  pauseEntry: null as { actorName: string; entry: { createdAt: Date } } | null,
  // The paused header's switch: the page derives it from the org's
  // amiPausedAt, with the pause entry naming who and when.
  paused: false,
}));
vi.mock('next/headers', () => ({
  headers: async () => {
    const headers = new Headers();
    if (state.viewerZone) headers.set('x-vercel-ip-timezone', state.viewerZone);
    return headers;
  },
}));
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'member' },
  }),
}));
vi.mock('@/core/ami/data', () => ({
  getAmiDayStats: async () => ({
    answeredAlone: 3,
    drafted: 1,
    handedOff: 1,
    firstReplyMinutes: 4,
    firstDay: false,
  }),
  listWorkspaceActivity: async () => [
    {
      entry: {
        id: 'act-1',
        organizationId: 'org-1',
        action: 'sent',
        actorType: 'ami',
        detail: null,
        conversationId: 'cnv-1',
        // The retest case: an entry made at 12:48 AM Eastern (05:48 UTC).
        createdAt: new Date('2026-12-10T05:48:00Z'),
      },
      actorName: null,
      subject: 'Invite a teammate',
      customerName: 'Nell Abara',
      pigeonholeName: 'Billing',
      holeOwnerName: null,
      draftRefundCents: null,
      assigneeName: null,
      draftApprovedByName: null,
    },
  ],
  listHouseRules: async () => [],
  listPigeonholesWithOwners: async () => [],
  getOrganizationRow: async () => ({
    // The on-duty line's release moment: midnight Eastern (TZ-1).
    setupFinishedAt: new Date('2026-12-10T05:00:00Z'),
    amiPausedAt: state.paused ? new Date('2026-12-10T05:40:00Z') : null,
  }),
  getLatestPauseEntry: async () => state.pauseEntry,
  // The cursor only decides the Show older control; these tests read words.
  nextActivityCursor: () => null,
}));
vi.mock('@/core/setup/data', () => ({
  listConnectors: async () => [],
}));
vi.mock('./actions', () => ({
  addHouseRuleAction: async () => {},
  loadOlderActivityAction: async () => ({ ok: true, data: { rows: [], nextCursor: null } }),
  pauseAmiAction: async () => ({ ok: true, data: null }),
  removeHouseRuleAction: async () => {},
  resumeAmiAction: async () => ({ ok: true, data: null }),
  setAmiReadingAction: async () => ({ ok: true, data: null }),
  setAutonomyAction: async () => ({ ok: true, data: null }),
}));

// The design leaves and the interactive cards keep the render focused on
// the header words and the log rows (the feed test mocks Chip the same way).
vi.mock('@design/components/Card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@design/components/Mascot', () => ({ Mascot: () => <span /> }));
vi.mock('@design/components/slot-link', () => ({
  SlotLink: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock('@design/components/Stat', () => ({ Stat: () => <span /> }));
vi.mock('@/features/ami/AmiHeaderActions', () => ({ AmiHeaderActions: () => <span /> }));
vi.mock('@/features/ami/AmiAutonomyCard', () => ({ AmiAutonomyCard: () => <span /> }));
vi.mock('@/features/ami/AmiReadingCard', () => ({ AmiReadingCard: () => <span /> }));
vi.mock('@/features/ami/AmiHouseRules', () => ({ AmiHouseRules: () => <span /> }));

async function renderAmiPage(): Promise<string> {
  const { default: AmiPage } = await import('./page');
  const { prelude } = await prerender(createElement(AmiPage));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  // React's static prerender separates adjacent text nodes with comment
  // markers; strip them so the tests read the words a person would.
  return html.replace(/<!-- -->/g, '');
}

/**
 * TZ-1 residue (the Dec 10 production retest): #288 fixed the thread
 * pages' clocks but left the Ami page on the server's runtime zone —
 * its log showed '5:48 AM' for an entry made at 12:48 AM Eastern. Every
 * clock on the page answers to the viewer's zone header, the same
 * plumbing the inbox pages use.
 */
describe('the Ami page in the workspace zone (TZ-1 residue)', () => {
  beforeEach(() => {
    state.viewerZone = null;
    state.pauseEntry = null;
  });

  it('renders the log row at the Eastern hour, never the UTC one', async () => {
    state.viewerZone = 'America/New_York';
    const html = await renderAmiPage();

    expect(html).toContain('12:48 AM');
    expect(html).not.toContain('5:48 AM');
  });

  it('reads the zone from the viewer header the inbox pages use', async () => {
    state.viewerZone = 'America/Los_Angeles';
    const html = await renderAmiPage();

    // The same instant, one zone west: 9:48 PM the evening before.
    expect(html).toContain('9:48 PM');
    expect(html).not.toContain('5:48 AM');
  });

  it('keeps the on-duty line in the zone (it derives from setupFinishedAt)', async () => {
    state.viewerZone = 'America/New_York';
    const html = await renderAmiPage();

    expect(html).toContain('On duty since 12:00 AM');
    expect(html).not.toContain('5:00 AM');
  });

  it('renders the paused-at stamp in the zone, not UTC', async () => {
    state.viewerZone = 'America/New_York';
    state.paused = true;
    state.pauseEntry = {
      actorName: 'Ashley',
      entry: { createdAt: new Date('2026-12-10T05:45:00Z') },
    };
    const html = await renderAmiPage();

    expect(html).toContain('Paused by Ashley at 12:45 AM');
    expect(html).not.toContain('5:45 AM');
  });
});
