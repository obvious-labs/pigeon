import { describe, expect, it } from 'vitest';

import type { SecurityEventRow } from '@/core/security/data';

import { SECURITY_LOG_END_LINE, securityEventTime, toSecurityEventView } from './view';

/** One data row with only the fields the mapper reads. */
function row(input: { action: string; actorName?: string | null }): SecurityEventRow {
  return {
    event: {
      id: 'se-1',
      organizationId: 'org-1',
      action: input.action,
      detail: 'Signed in.',
      actorUserId: 'u-1',
      createdAt: new Date('2026-12-11T10:42:00Z'),
    },
    actorName: input.actorName === undefined ? 'Wren Okafor' : input.actorName,
  } as SecurityEventRow;
}

/**
 * The security log's row shaping (issue #331): the detail drawn as
 * written, the chip from the closed vocabulary, the clock in the zone
 * the page passes (TZ-1), and an unknown action dropped rather than
 * invented.
 */
describe('security log view', () => {
  it('draws the detail, the actor and the chip in the given zone', () => {
    const view = toSecurityEventView(row({ action: 'sign_in' }), 'UTC');
    expect(view).toEqual({
      id: 'se-1',
      at: '2026-12-11T10:42:00.000Z',
      time: securityEventTime(new Date('2026-12-11T10:42:00Z'), 'UTC'),
      detail: 'Signed in.',
      actorName: 'Wren Okafor',
      chip: { words: 'Sign-in', tone: 'neutral' },
    });
  });

  it('renders without an actor line when the row names no person', () => {
    const view = toSecurityEventView(row({ action: 'sign_out', actorName: null }), 'UTC');
    expect(view?.actorName).toBeNull();
  });

  it('drops a row whose action the vocabulary does not carry', () => {
    expect(toSecurityEventView(row({ action: 'sorted' }), 'UTC')).toBeNull();
  });

  it('pins the end line', () => {
    expect(SECURITY_LOG_END_LINE).toBe('That is everything the log has recorded.');
  });
});
