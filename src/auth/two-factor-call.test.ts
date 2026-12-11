/**
 * The two-factor call helper's header builder (issue #330): the property
 * whose absence broke production (the F1 regression). A Next server
 * action's request carries a non-JSON content-type; forwarded wholesale,
 * Better Auth's router refuses the endpoint with 415 before it runs, and
 * "Turn on" did nothing. The builder must forward the session cookie and
 * the origin, and set the content-type the router requires itself.
 */
import { describe, expect, it } from 'vitest';

import { twoFactorEndpointHeaders } from './two-factor-call';

describe('twoFactorEndpointHeaders', () => {
  it('replaces a server-action content-type with the JSON one the router requires', () => {
    const browser = new Headers({
      'content-type': 'text/plain;charset=UTF-8',
      cookie: 'better-auth.session_token=ticket',
      origin: 'https://trypigeon.app',
    });
    const headers = twoFactorEndpointHeaders(browser);
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.get('cookie')).toBe('better-auth.session_token=ticket');
    expect(headers.get('origin')).toBe('https://trypigeon.app');
  });

  it('replaces a multipart content-type the same way (form-shaped actions)', () => {
    const browser = new Headers({
      'content-type': 'multipart/form-data; boundary=----x',
      cookie: 'better-auth.session_token=ticket',
      origin: 'https://trypigeon.app',
    });
    const headers = twoFactorEndpointHeaders(browser);
    expect(headers.get('content-type')).toBe('application/json');
  });

  it('falls back to the referer for the origin when the request carried none', () => {
    const browser = new Headers({
      referer: 'https://trypigeon.app/settings/security',
      cookie: 'better-auth.session_token=ticket',
    });
    const headers = twoFactorEndpointHeaders(browser);
    expect(headers.get('origin')).toBe('https://trypigeon.app');
  });

  it('sends no origin when the browser sent neither an origin nor a referer', () => {
    const browser = new Headers({ cookie: 'better-auth.session_token=ticket' });
    const headers = twoFactorEndpointHeaders(browser);
    expect(headers.get('origin')).toBeNull();
    expect(headers.get('cookie')).toBe('better-auth.session_token=ticket');
    expect(headers.get('content-type')).toBe('application/json');
  });
});
