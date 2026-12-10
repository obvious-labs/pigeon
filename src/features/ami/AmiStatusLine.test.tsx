/**
 * The header's status line under the browser-zone fix (todo_A5kNVApy):
 * the deployed-runtime finding is that Vercel's `x-vercel-ip-timezone` is
 * the egress IP's geo zone — the independent walk's Eastern browser read
 * exactly UTC-8 behind an Oregon egress. The line starts on the request
 * header's zone (the server drew those exact words, so hydration matches)
 * and re-words itself in the browser's own Intl zone after mount.
 */
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { AmiStatusLine } from './AmiStatusLine';
import { statusLineWords } from './view';

const ON_DUTY_SINCE = new Date('2026-12-10T09:00:00Z');
const PAUSED_AT = new Date('2026-12-10T10:33:00Z');

function renderLine(props: {
  timeZone: string;
  paused: boolean;
  pausedBy?: string;
  pausedAt?: Date | null;
  onDutySince?: Date | null;
}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <AmiStatusLine
        timeZone={props.timeZone}
        paused={props.paused}
        pausedBy={props.pausedBy ?? 'Ashley'}
        pausedAt={props.pausedAt ?? null}
        onDutySince={props.onDutySince ?? null}
        initialLine={statusLineWords(props.timeZone, {
          paused: props.paused,
          pausedBy: props.pausedBy ?? 'Ashley',
          pausedAt: props.pausedAt ?? null,
          onDutySince: props.onDutySince ?? null,
        })}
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

describe('the header status line follows the browser zone (todo_A5kNVApy)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('an Eastern browser behind a Pacific egress re-words the on-duty line Eastern after mount', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/New_York',
    } as Intl.ResolvedDateTimeFormatOptions);
    const line = renderLine({ timeZone: 'UTC', paused: false, onDutySince: ON_DUTY_SINCE });
    try {
      // 9:00 UTC at Eastern is the builder's 4:00 AM on-duty pin.
      expect(line.html()).toContain('4:00 AM');
      expect(line.html()).not.toContain('9:00 AM');
    } finally {
      line.unmount();
    }
  });

  it('re-words the paused-at stamp in the browser zone after mount', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'America/New_York',
    } as Intl.ResolvedDateTimeFormatOptions);
    const line = renderLine({
      timeZone: 'UTC',
      paused: true,
      pausedBy: 'Ashley',
      pausedAt: PAUSED_AT,
    });
    try {
      expect(line.html()).toContain('Paused by Ashley at 5:33 AM');
      expect(line.html()).not.toContain('10:33 AM');
    } finally {
      line.unmount();
    }
  });
});
