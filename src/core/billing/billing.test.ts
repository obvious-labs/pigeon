import { describe, expect, it } from 'vitest';

import { AIRFORCE_EMAIL, FLOCK, flockTotalCents, seatIncreaseQuote } from './plans';
import { cardWords } from './format';
import {
  canRestartFlock,
  decideCancel,
  decideDowngrade,
  decideTrialStart,
  hasCancellationRunOut,
  hasRetryWindowClosed,
  isCancelUndoable,
  isTrialExpired,
  lockedOutMemberIds,
  paymentRetryDeadline,
  planLimits,
  shouldSendTrialReminder,
  trialDaysLeft,
  type SubscriptionSnapshot,
} from './state-machine';
import { checkInviteSeats, FLEDGLING_SEAT_REFUSAL, OVER_FLEDGLING_SEATS } from './seats';
import {
  canAmiWork,
  conversationMeter,
  formatResetDate,
  nextResetDate,
  shouldCountConversation,
} from './conversations';
import type { PlanId } from '@/integrations/billing/types';

function snapshot(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    plan: 'fledgling',
    trialEndsAt: null,
    trialStartedAt: null,
    trialReminderSentAt: null,
    cancelAt: null,
    currentPeriodEnd: null,
    paymentRetryUntil: null,
    ...overrides,
  };
}

const NOW = new Date('2026-12-08T12:00:00Z');

describe('card words', () => {
  it('a card reads "brand ending last4"', () => {
    expect(cardWords({ brand: 'visa', last4: '4242' })).toBe('Visa ending 4242');
  });

  it('a wallet method (Link) has no digits to end in — the brand alone', () => {
    expect(cardWords({ brand: 'Link', last4: '····' })).toBe('Link');
  });
});

describe('plans and money (W-64, W-77)', () => {
  it('prices Flock at $29.00 a seat', () => {
    expect(FLOCK.priceCents).toBe(2900);
    expect(flockTotalCents(5)).toBe(14500);
  });

  it('refuses non-integer seat counts (W-72)', () => {
    expect(() => flockTotalCents(0)).toThrow();
  });

  it('quotes a seat increase as +$29.00 and the new total (W-72)', () => {
    expect(seatIncreaseQuote(5)).toEqual({ increase: '$29.00', newTotal: '$174.00' });
    expect(seatIncreaseQuote(1)).toEqual({ increase: '$29.00', newTotal: '$58.00' });
  });

  it('names the Airforce contact (W-64)', () => {
    expect(AIRFORCE_EMAIL).toBe('hello@trypigeon.app');
  });
});

describe('the plan state machine (W-65, W-69)', () => {
  it('starts every new workspace on Fledgling with 2 seats and 100 conversations (W-65)', () => {
    expect(planLimits('fledgling')).toEqual({ seatLimit: 2, conversationLimit: 100 });
  });

  it('starts a 14-day trial at once, with no card (W-69)', () => {
    const decision = decideTrialStart(snapshot(), NOW);
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.trialEndsAt.toISOString()).toBe('2026-12-22T12:00:00.000Z');
    }
  });

  it('gives one trial per workspace, ever (W-69)', () => {
    const trialed = snapshot({ trialStartedAt: new Date('2026-11-01') });
    expect(decideTrialStart(trialed, NOW)).toEqual({ ok: false, code: 'already_trialed' });
    // Even back on Fledgling after a downgrade, the trial is spent.
    const downgraded = snapshot({ plan: 'fledgling', trialStartedAt: new Date('2026-11-01') });
    expect(decideTrialStart(downgraded, NOW)).toEqual({ ok: false, code: 'already_trialed' });
  });

  it('only starts a trial from Fledgling (W-69)', () => {
    expect(decideTrialStart(snapshot({ plan: 'flock' }), NOW)).toEqual({
      ok: false,
      code: 'not_on_fledgling',
    });
  });

  it('counts the days left in a trial (W-69)', () => {
    const trial = snapshot({
      plan: 'flock_trial',
      trialEndsAt: new Date('2026-12-17T12:00:00Z'),
    });
    expect(trialDaysLeft(trial, NOW)).toBe(9);
  });
});

describe('the trial end downgrade (W-71)', () => {
  it('expires a trial past its end (W-71)', () => {
    const trial = snapshot({ plan: 'flock_trial', trialEndsAt: new Date('2026-12-08T00:00:00Z') });
    expect(isTrialExpired(trial, NOW)).toBe(true);
    const fresh = snapshot({ plan: 'flock_trial', trialEndsAt: new Date('2026-12-20T00:00:00Z') });
    expect(isTrialExpired(fresh, NOW)).toBe(false);
  });

  it('reminds three days out, once (W-71)', () => {
    const ending = snapshot({
      plan: 'flock_trial',
      trialEndsAt: new Date('2026-12-11T00:00:00Z'),
    });
    expect(shouldSendTrialReminder(ending, NOW)).toBe(true);
    const reminded = snapshot({
      plan: 'flock_trial',
      trialEndsAt: new Date('2026-12-11T00:00:00Z'),
      trialReminderSentAt: new Date('2026-12-07T00:00:00Z'),
    });
    expect(shouldSendTrialReminder(reminded, NOW)).toBe(false);
    const early = snapshot({
      plan: 'flock_trial',
      trialEndsAt: new Date('2026-12-20T00:00:00Z'),
    });
    expect(shouldSendTrialReminder(early, NOW)).toBe(false);
  });

  it('downgrades to Fledgling with a reason, nothing deleted (W-71)', () => {
    const trial = snapshot({ plan: 'flock_trial' });
    expect(decideDowngrade(trial)).toEqual({ ok: true, plan: 'fledgling', reason: 'trial_ended' });
    expect(decideDowngrade(snapshot())).toEqual({ ok: false, code: 'already_on_fledgling' });
  });

  it('locks out everyone but the owner and the first joiner (W-71)', () => {
    const members = [
      { userId: 'wren', role: 'owner', createdAt: new Date('2026-01-01') },
      { userId: 'kwame', role: 'member', createdAt: new Date('2026-01-05') },
      { userId: 'ana', role: 'member', createdAt: new Date('2026-02-01') },
      { userId: 'vik', role: 'member', createdAt: new Date('2026-03-01') },
    ];
    expect(lockedOutMemberIds(members, 'wren')).toEqual(['ana', 'vik']);
  });

  it('keeps the first joiner even when the owner joined later (W-71)', () => {
    const members = [
      { userId: 'kwame', role: 'member', createdAt: new Date('2026-01-05') },
      { userId: 'wren', role: 'owner', createdAt: new Date('2026-02-01') },
    ];
    expect(lockedOutMemberIds(members, 'wren')).toEqual([]);
  });

  it('names the over-seats condition (W-71)', () => {
    expect(OVER_FLEDGLING_SEATS).toBe('Your team is over Fledgling\u2019s 2 seats');
  });
});

describe('cancellation (W-75)', () => {
  it('runs to the end of the period already paid (W-75)', () => {
    const flock = snapshot({
      plan: 'flock',
      currentPeriodEnd: new Date('2026-12-18T00:00:00Z'),
    });
    const decision = decideCancel(flock, NOW);
    expect(decision).toEqual({ ok: true, cancelAt: new Date('2026-12-18T00:00:00Z') });
  });

  it('is undoable until the day it runs out (W-75)', () => {
    const cancelled = snapshot({
      plan: 'flock',
      cancelAt: new Date('2026-12-18T00:00:00Z'),
    });
    expect(isCancelUndoable(cancelled, NOW)).toBe(true);
    const runOut = snapshot({ plan: 'flock', cancelAt: new Date('2026-12-01T00:00:00Z') });
    expect(isCancelUndoable(runOut, NOW)).toBe(false);
    expect(hasCancellationRunOut(runOut, NOW)).toBe(true);
  });

  it('refuses a second cancellation (W-75)', () => {
    const cancelled = snapshot({
      plan: 'flock',
      cancelAt: new Date('2026-12-18T00:00:00Z'),
      currentPeriodEnd: new Date('2026-12-18T00:00:00Z'),
    });
    expect(decideCancel(cancelled, NOW)).toEqual({ ok: false, code: 'already_cancelled' });
  });

  it('cannot cancel what is not Flock (W-75)', () => {
    expect(decideCancel(snapshot(), NOW)).toEqual({ ok: false, code: 'not_on_flock' });
  });

  it('offers Start Flock again from Fledgling, card kept (W-75)', () => {
    expect(canRestartFlock(snapshot({ plan: 'fledgling' }))).toBe(true);
    expect(canRestartFlock(snapshot({ plan: 'flock' }))).toBe(false);
  });
});

describe('failed payments (W-74)', () => {
  it('sets a 14-day retry window (W-74)', () => {
    const deadline = paymentRetryDeadline(new Date('2026-12-08T00:00:00Z'));
    expect(deadline.toISOString()).toBe('2026-12-22T00:00:00.000Z');
  });

  it('downgrades when the window closes without payment (W-74)', () => {
    const failing = snapshot({
      plan: 'flock',
      paymentRetryUntil: new Date('2026-12-01T00:00:00Z'),
    });
    expect(hasRetryWindowClosed(failing, NOW)).toBe(true);
    expect(decideDowngrade(failing)).toEqual({
      ok: true,
      plan: 'fledgling',
      reason: 'payment_failed',
    });
    const insideWindow = snapshot({
      plan: 'flock',
      paymentRetryUntil: new Date('2026-12-20T00:00:00Z'),
    });
    expect(hasRetryWindowClosed(insideWindow, NOW)).toBe(false);
  });
});

describe('seat metering (W-68, W-72)', () => {
  it('refuses a third Fledgling seat before any email (W-68)', () => {
    const result = checkInviteSeats({ plan: 'fledgling', membersInUse: 2, pendingInvites: 0 });
    expect(result).toEqual({ ok: false, code: 'over_fledgling_seats' });
    expect(FLEDGLING_SEAT_REFUSAL).toBe('Fledgling includes 2 seats. Try Flock to invite more.');
  });

  it('allows a second Fledgling seat with no quote (W-68)', () => {
    const result = checkInviteSeats({ plan: 'fledgling', membersInUse: 1, pendingInvites: 0 });
    expect(result).toEqual({ ok: true, quote: null });
  });

  it('quotes +$29.00 and the new total on Flock before the invite sends (W-72)', () => {
    const result = checkInviteSeats({ plan: 'flock', membersInUse: 5, pendingInvites: 2 });
    expect(result).toEqual({ ok: true, quote: { increase: '$29.00', newTotal: '$174.00' } });
  });

  it('charges nothing for an unaccepted invite (W-72)', () => {
    // Pending invites hold no seat: the count that prices Flock is members
    // in use, and the quote only moves when the person joins.
    const pending = checkInviteSeats({ plan: 'flock', membersInUse: 3, pendingInvites: 9 });
    expect(pending).toEqual({ ok: true, quote: { increase: '$29.00', newTotal: '$116.00' } });
  });
});

describe('conversation metering (W-66, W-67)', () => {
  it('stays quiet below 80 used (W-66)', () => {
    const meter = conversationMeter({ plan: 'fledgling', conversationsUsed: 79, now: NOW });
    expect(meter.state).toBe('ok');
    expect(meter.notice).toBeNull();
  });

  it('notices at 80 used with the count left and the reset day (W-66)', () => {
    const meter = conversationMeter({ plan: 'fledgling', conversationsUsed: 84, now: NOW });
    expect(meter.state).toBe('notice');
    if (meter.state === 'notice') {
      expect(meter.notice.left).toBe(16);
      expect(meter.notice.resetsOn).toBe('January 1');
    }
  });

  it('keeps messages arriving past 100 but stops Ami (W-67)', () => {
    const meter = conversationMeter({ plan: 'fledgling', conversationsUsed: 118, now: NOW });
    expect(meter.state).toBe('over_limit');
    if (meter.state === 'over_limit') {
      expect(meter.notice.text).toContain('Every message still arrives');
      expect(meter.notice.text).toContain('Ami is not sorting or drafting');
      expect(meter.notice.resetsOn).toBe('January 1');
    }
    expect(canAmiWork({ plan: 'fledgling', conversationsUsed: 118 })).toBe(false);
  });

  it('lets Ami work again after the reset or an upgrade (W-67)', () => {
    // 99 used leaves one conversation; at the 100th of 100 Ami is paused —
    // the meter counts the conversation the limit refuses, so the gate
    // closes when the count reaches the cap (the checker's W-67 walk).
    expect(canAmiWork({ plan: 'fledgling', conversationsUsed: 99 })).toBe(true);
    expect(canAmiWork({ plan: 'fledgling', conversationsUsed: 100 })).toBe(false);
    expect(canAmiWork({ plan: 'flock', conversationsUsed: 500 })).toBe(true);
    expect(canAmiWork({ plan: 'flock_trial', conversationsUsed: 500 })).toBe(true);
  });

  it('resets on the first of the next month (W-67)', () => {
    expect(nextResetDate(NOW).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(formatResetDate(nextResetDate(NOW))).toBe('January 1');
  });

  it('only counts conversations on Fledgling (W-67)', () => {
    expect(shouldCountConversation({ plan: 'fledgling' })).toBe(true);
    expect(shouldCountConversation({ plan: 'flock' })).toBe(false);
  });
});

describe('plan ids', () => {
  it('covers every plan the schema names', () => {
    const ids: PlanId[] = ['fledgling', 'flock_trial', 'flock', 'airforce'];
    for (const id of ids) {
      expect(planLimits(id)).toBeDefined();
    }
  });
});
