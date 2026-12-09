/**
 * The sync service's pure mapping, unit-tested here. The cycle itself
 * (cursor init, resume, dedup, crash-retry) is database behavior and
 * lives in the PGlite suite.
 */
import { describe, expect, it } from 'vitest';

import { toInboundEvent } from './service';

describe('toInboundEvent', () => {
  it('maps the Gmail message id onto the delivery identity', () => {
    const event = toInboundEvent({
      id: 'g-189f',
      threadId: 't-1',
      from: 'Nell <nell@x.example>',
      to: 'support@birdseed.example',
      subject: 'Re: Hi',
      body: 'Body text.',
      receivedAt: '2026-12-09T12:00:00Z',
    });
    expect(event).toEqual({
      from: 'Nell <nell@x.example>',
      to: 'support@birdseed.example',
      subject: 'Re: Hi',
      body: 'Body text.',
      messageId: 'g-189f',
      threadId: 't-1',
      receivedAt: '2026-12-09T12:00:00Z',
    });
  });
});
