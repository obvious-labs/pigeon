/**
 * The visitor-identity seam (the Dec 9 sweep, D-16): a chat visitor who
 * has given no address carries a synthetic marker email so the domain's
 * upsert and the email fallback have something to key on. The marker is
 * internal plumbing — the customer panel and every other display path
 * must never render it. `isSyntheticVisitorEmail` (upstream, CK-5) asks
 * the name question; `realVisitorEmail` (D-16) asks the display one.
 */
import { describe, expect, it } from 'vitest';

import {
  SYNTHETIC_EMAIL_DOMAIN,
  isSyntheticVisitorEmail,
  realVisitorEmail,
} from './visitor-identity';

describe('realVisitorEmail (D-16)', () => {
  it('passes a real saved address through', () => {
    expect(realVisitorEmail('imani@birdseed.example')).toBe('imani@birdseed.example');
  });

  it('hides the synthetic chat-visitor marker address', () => {
    expect(
      realVisitorEmail('chat-visitor-22ea2d45-1a2b-3c4d-5e6f-7a8b9c0d1e2f@chat.pigeon.invalid'),
    ).toBeNull();
  });

  it('treats any address on the marker domain as plumbing', () => {
    expect(realVisitorEmail(`anything${SYNTHETIC_EMAIL_DOMAIN}`)).toBeNull();
  });

  it('is null when no address is stored at all', () => {
    expect(realVisitorEmail(null)).toBeNull();
    expect(realVisitorEmail(undefined)).toBeNull();
  });
});

describe('isSyntheticVisitorEmail (upstream, CK-5)', () => {
  it('for non-empty addresses, synthetic equals no displayable email', () => {
    for (const email of ['a@b.example', `x${SYNTHETIC_EMAIL_DOMAIN}`]) {
      expect(isSyntheticVisitorEmail(email)).toBe(realVisitorEmail(email) === null);
    }
  });

  it('treats an absent address as not synthetic, still not displayable', () => {
    expect(isSyntheticVisitorEmail(null)).toBe(false);
    expect(isSyntheticVisitorEmail(undefined)).toBe(false);
    expect(realVisitorEmail(null)).toBeNull();
    expect(realVisitorEmail(undefined)).toBeNull();
  });
});
