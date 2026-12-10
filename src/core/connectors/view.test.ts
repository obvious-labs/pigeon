import { describe, expect, it } from 'vitest';

import {
  buildConnectorsView,
  showGoogleUnverifiedAlert,
  stateChip,
  syncedSegment,
  type ConnectorRowInput,
} from './view';
import type { ConnectorCardState } from './copy';

describe('syncedSegment (W-55: the Notion card shows the live last-synced time)', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');

  it('says "synced just now" while the sync is fresh', () => {
    expect(syncedSegment(new Date('2026-12-09T09:57:00.000Z'), now)).toBe('synced just now');
  });

  it('falls back to the clock time after the fresh window', () => {
    expect(syncedSegment(new Date('2026-12-08T09:00:00.000Z'), now)).toBe('synced Dec 8, 9:00 AM');
  });

  it('is null when the row has never synced', () => {
    expect(syncedSegment(null, now)).toBeNull();
  });
});
describe('the needs-attention scope line (W-59, the error wording pattern)', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');

  function row(overrides: Partial<ConnectorRowInput>): ConnectorRowInput {
    return {
      kind: 'gmail',
      state: 'needs_attention',
      scopes: 'read, send',
      externalAccount: 'support@birdseed.example',
      connectedByName: 'Wren Daoust',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      lastSyncedAt: new Date('2026-12-09T08:41:00.000Z'),
      ...overrides,
    };
  }

  function view(row_: ConnectorRowInput) {
    const v = buildConnectorsView(
      {
        rows: [row_],
        widgetSites: [],
        widgetKey: null,
        slackChannelNames: [],
        starterPrompts: [],
        nestVotes: {},
        myNestVotes: [],
        notice: null,
      },
      now,
    );
    return v.groups.flatMap((g) => g.cards).find((c) => c.kind === row_.kind)!;
  }

  it('names what happened, the stop time, and the one action (woc_er6)', () => {
    expect(view(row({})).scopeLine).toBe(
      'Access was revoked in Gmail. Nothing has been read since Dec 9, 8:41 AM. Connect Gmail again on this card.',
    );
  });

  it('says nothing has been read through the connection when it never synced', () => {
    expect(view(row({ lastSyncedAt: null })).scopeLine).toBe(
      'Access was revoked in Gmail. Nothing has been read through this connection. Connect Gmail again on this card.',
    );
  });

  it('words the chat widget as "the widget"', () => {
    expect(view(row({ kind: 'chat_widget' })).scopeLine ?? '').toContain(
      'Access was revoked in the widget.',
    );
  });
});
describe('stateChip (W-58: every card names its state, never an empty slot)', () => {
  const states: readonly ConnectorCardState[] = [
    'connected',
    'not_connected',
    'needs_attention',
    'refused',
  ];

  it('names a connected card Connected in green', () => {
    expect(stateChip('connected')).toEqual({ label: 'Connected', tone: 'green' });
  });

  it('names a card needing attention Needs attention in orange', () => {
    expect(stateChip('needs_attention')).toEqual({ label: 'Needs attention', tone: 'orange' });
  });

  it('shows the exact words Not connected, in the neutral tone, on a disconnected card', () => {
    // The disconnect regression (W-58): the card keeps a visible state chip
    // — the state is not just implied by the Connected chip vanishing.
    expect(stateChip('not_connected')).toEqual({ label: 'Not connected', tone: 'neutral' });
    expect(stateChip('refused')).toEqual({ label: 'Not connected', tone: 'neutral' });
  });

  it('gives every card state a chip, so no card can render an empty slot', () => {
    for (const state of states) {
      const chip = stateChip(state);
      expect(chip.label.length, state).toBeGreaterThan(0);
    }
  });
});

/** The Gmail card's unverified-app alert gate (todo_CeWSYDVo, DB-5): hosted
 * only, and only while Google's verification is pending. */
/**
 * GH-1 (todo_OYwI6hF9): a connected GitHub row without the stored
 * installation id cannot serve a read in a deployed environment. The card
 * reads the honest rule, so it must render Not connected with no scope
 * line, no "Connected … by …" meta and no account, and the page's count
 * must drop with it — the same condition githubConnectorForWorkspace reads.
 */
describe('the honest-state rule on a tokenless GitHub row (GH-1)', () => {
  const seededGithubRow: ConnectorRowInput = {
    kind: 'github',
    state: 'connected',
    scopes: 'issues, pull requests',
    externalAccount: 'birdseed/app',
    connectedByName: 'Imani Brooks',
    createdAt: new Date('2026-12-10T05:52:00Z'),
    lastSyncedAt: null,
    // The seeded row stores no installation id, so the data layer reports
    // it tokenless — exactly the row shape githubConnectorForWorkspace
    // refuses to build a read connector from.
    hasAccessToken: false,
  };
  const data = (rows: ConnectorRowInput[]) => ({
    rows,
    slackChannelNames: [],
    widgetSites: [],
    widgetKey: null,
    starterPrompts: [],
    nestVotes: {},
    myNestVotes: [],
    notice: null,
  });
  const githubCard = (view: ReturnType<typeof buildConnectorsView>) =>
    view.groups.flatMap((group) => group.cards).find((card) => card.kind === 'github');

  it('renders Not connected, with no account, scope line or meta, in a deployed environment', () => {
    const view = buildConnectorsView(data([seededGithubRow]), new Date(), true);
    const card = githubCard(view);
    expect(card?.state).toBe('not_connected');
    expect(card?.account).toBeNull();
    expect(card?.scopeLine).toBeNull();
    expect(card?.connectedMeta).toBeNull();
    expect(view.countConnected).toBe(0);
  });

  it('keeps the emulated demo draw connected (CI, sandbox, checker venues)', () => {
    const view = buildConnectorsView(data([seededGithubRow]), new Date(), false);
    const card = githubCard(view);
    expect(card?.state).toBe('connected');
    expect(card?.account).toBe('birdseed/app');
    expect(card?.connectedMeta).toContain('Connected');
  });

  it('keeps a real GitHub connection connected in a deployed environment', () => {
    const view = buildConnectorsView(
      data([{ ...seededGithubRow, hasAccessToken: true }]),
      new Date(),
      true,
    );
    expect(githubCard(view)?.state).toBe('connected');
    expect(view.countConnected).toBe(1);
  });
});

describe('showGoogleUnverifiedAlert (todo_CeWSYDVo)', () => {
  const env = (overrides: Partial<{ googleOauthVerified: boolean; siteWidgetKey: string }>) => ({
    googleOauthVerified: false,
    siteWidgetKey: undefined,
    ...overrides,
  });

  it('shows on the hosted deployment while verification is pending', () => {
    expect(showGoogleUnverifiedAlert(env({ siteWidgetKey: 'k' }))).toBe(true);
  });

  it('disappears once GOOGLE_OAUTH_VERIFIED flips true', () => {
    expect(showGoogleUnverifiedAlert(env({ siteWidgetKey: 'k', googleOauthVerified: true }))).toBe(
      false,
    );
  });

  it('never shows for a self-hosted fork, which has no SITE_WIDGET_KEY', () => {
    expect(showGoogleUnverifiedAlert(env({}))).toBe(false);
    expect(
      showGoogleUnverifiedAlert(env({ siteWidgetKey: undefined, googleOauthVerified: true })),
    ).toBe(false);
  });
});
