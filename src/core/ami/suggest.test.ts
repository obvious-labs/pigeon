/**
 * Pins the Partnerships suggestion's honesty (CK-3, production walk): the
 * banner's count is the workspace's real number — never the prototype's
 * eleven — and the sentence stays whole when no teammate can be named.
 */
import { describe, expect, it } from 'vitest';

import { isPartnershipPitch, suggestionHeadline, suggestionLine } from './suggest';

describe('suggestionLine (CK-3)', () => {
  it('says the real count, plural, with the owner named', () => {
    expect(suggestionLine(4, 'Marisol')).toBe(
      "4 messages filed under How-to this month were really partnership pitches. They'd be better off with Marisol.",
    );
  });

  it('singles one message', () => {
    expect(suggestionLine(1, 'Marisol')).toBe(
      "1 message filed under How-to this month was really a partnership pitch. They'd be better off with Marisol.",
    );
  });

  it('keeps the sentence whole when there is no owner to name', () => {
    expect(suggestionLine(2, null)).toBe(
      "2 messages filed under How-to this month were really partnership pitches. They'd be better off with a person.",
    );
    // The truncated "with your." was the walked build's bug: an empty
    // first name must fall back to "a person", never end the sentence
    // mid-phrase.
    expect(suggestionLine(2, '')).toContain('better off with a person.');
    expect(suggestionLine(2, '   ')).toContain('better off with a person.');
  });
});

describe('isPartnershipPitch (CK-3)', () => {
  it('matches the words a pitch uses', () => {
    expect(isPartnershipPitch('Do you integrate with Jira?')).toBe(true);
    expect(isPartnershipPitch('We would love to explore a partnership')).toBe(true);
    expect(isPartnershipPitch("Let's work together on co-marketing")).toBe(true);
    expect(isPartnershipPitch('Interested in a revenue share arrangement?')).toBe(true);
  });

  it('does not catch everyday support words', () => {
    expect(isPartnershipPitch('My apartment Wi-Fi drops the connection')).toBe(false);
    expect(isPartnershipPitch('The export button does nothing in Safari')).toBe(false);
    expect(isPartnershipPitch('My card was charged twice this month.')).toBe(false);
  });
});

describe('suggestionHeadline', () => {
  it('keeps the prototype headline', () => {
    expect(suggestionHeadline()).toBe('Ami suggests a new pigeonhole: Partnerships');
  });
});
