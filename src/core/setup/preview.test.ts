import { describe, expect, it } from 'vitest';

import { formatPreviewTime, recentPreviewRows, senderName } from './preview';

/**
 * The step-1 past-mail preview's view model (the hardcoded-samples defect,
 * 2026-12-09): rows must come from the fetched messages alone — the sender
 * as the From header names them, the real subject, a real time. Nothing
 * here may invent a name.
 */
function message(overrides: Partial<Parameters<typeof recentPreviewRows>[0][number]> = {}) {
  return {
    threadId: 'thread-1',
    from: 'nell@acme.example',
    to: 'support@birdseed.example',
    subject: 'Dark mode, please',
    body: 'Any chance of a dark theme?',
    receivedAt: '2026-12-08T09:00:00.000Z',
    ...overrides,
  };
}

describe('senderName', () => {
  it('reads the display name from an angled From header', () => {
    expect(senderName('Nell Abara <nell@acme.example>')).toBe('Nell Abara');
  });

  it('drops the quotes around a quoted display name', () => {
    expect(senderName('"Nell Abara" <nell@acme.example>')).toBe('Nell Abara');
  });

  it('keeps a bare address as the address, never a guessed name', () => {
    expect(senderName('nell@acme.example')).toBe('nell@acme.example');
  });

  it('degrades a nameless angled address to the address', () => {
    expect(senderName('<nell@acme.example>')).toBe('nell@acme.example');
  });
});

describe('formatPreviewTime', () => {
  it('formats the prototype\u2019s "Nov 12, 10:32 AM" shape (UTC)', () => {
    expect(formatPreviewTime('2026-11-12T10:32:00.000Z')).toBe('Nov 12, 10:32 AM');
  });

  it('returns an empty string for an unparseable date, never a made-up time', () => {
    expect(formatPreviewTime('not a date')).toBe('');
  });
});

describe('recentPreviewRows', () => {
  it('orders the newest message first and caps the list at three rows', () => {
    const rows = recentPreviewRows([
      message({ threadId: 't-old', receivedAt: '2026-12-06T09:00:00.000Z' }),
      message({ threadId: 't-newest', receivedAt: '2026-12-08T11:00:00.000Z' }),
      message({ threadId: 't-middle', receivedAt: '2026-12-07T09:00:00.000Z' }),
      message({ threadId: 't-oldest', receivedAt: '2026-12-05T09:00:00.000Z' }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(['t-newest', 't-middle', 't-old']);
  });

  it('carries the sender, subject and raw received date through untouched', () => {
    const rows = recentPreviewRows([
      message({
        threadId: 't-1',
        from: 'Viktor Elmgren <viktor@tidewater.example>',
        subject: 'Changing our renewal terms',
        receivedAt: '2026-12-08T10:05:00.000Z',
      }),
    ]);
    expect(rows).toEqual([
      {
        id: 't-1',
        sender: 'Viktor Elmgren',
        subject: 'Changing our renewal terms',
        receivedAt: '2026-12-08T10:05:00.000Z',
      },
    ]);
  });

  it('sorts messages with unparseable dates after the dated ones, in their original order', () => {
    const rows = recentPreviewRows([
      message({ threadId: 't-undated-a', receivedAt: 'garbage a' }),
      message({ threadId: 't-dated', receivedAt: '2026-12-08T09:00:00.000Z' }),
      message({ threadId: 't-undated-b', receivedAt: 'garbage b' }),
    ]);
    expect(rows.map((row) => row.id)).toEqual(['t-dated', 't-undated-a', 't-undated-b']);
  });

  it('returns no rows for an empty inbox', () => {
    expect(recentPreviewRows([])).toEqual([]);
  });
});
