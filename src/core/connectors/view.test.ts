import { describe, expect, it } from 'vitest';

import { buildConnectorsView, syncedSegment, type ConnectorRowInput } from './view';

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
