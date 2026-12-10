import { describe, expect, it } from 'vitest';

import { NextResponse, NextRequest } from 'next/server';

// The CK-1/CK-13 regression tests: an old underscore pigeonhole address
// (/inbox/how_to) must 301 to the hyphenated form, and a legacy filter
// value (?filter=needs_you) must 301 to the hyphenated query param. The
// pure canonicalizer is what the proxy calls; the wire tests prove the
// proxy answers with the permanent redirect.
import { canonicalizeInboxAddress, proxy } from './proxy';

describe('canonicalizeInboxAddress (CK-1, CK-13)', () => {
  it('hyphenates a legacy underscore hole segment', () => {
    expect(canonicalizeInboxAddress('/inbox/how_to', new URLSearchParams())).toEqual({
      pathname: '/inbox/how-to',
      search: '',
      changed: true,
    });
  });

  it('hyphenates a legacy hole segment deeper in the address, conversation id included', () => {
    expect(
      canonicalizeInboxAddress(
        '/inbox/needs_a_human/9f0c6d1e-2a34-4c5d-8e7f-001122334455',
        new URLSearchParams(),
      ),
    ).toEqual({
      pathname: '/inbox/needs-a-human/9f0c6d1e-2a34-4c5d-8e7f-001122334455',
      search: '',
      changed: true,
    });
  });

  it('leaves a hyphenated address alone', () => {
    expect(canonicalizeInboxAddress('/inbox/how-to', new URLSearchParams()).changed).toBe(false);
    expect(canonicalizeInboxAddress('/inbox/all', new URLSearchParams()).changed).toBe(false);
  });

  it('rewrites a legacy underscore filter value', () => {
    expect(canonicalizeInboxAddress('/inbox/all', new URLSearchParams('filter=needs_you'))).toEqual(
      {
        pathname: '/inbox/all',
        search: '?filter=needs-you',
        changed: true,
      },
    );
    expect(
      canonicalizeInboxAddress('/inbox/all', new URLSearchParams('filter=ami_handled')),
    ).toEqual({
      pathname: '/inbox/all',
      search: '?filter=ami-handled',
      changed: true,
    });
  });

  it('rewrites path and filter together in one redirect', () => {
    expect(
      canonicalizeInboxAddress('/inbox/feature_request', new URLSearchParams('filter=ami_handled')),
    ).toEqual({
      pathname: '/inbox/feature-request',
      search: '?filter=ami-handled',
      changed: true,
    });
  });

  it('leaves canonical filter values and other params alone', () => {
    const unchanged = canonicalizeInboxAddress(
      '/inbox/all',
      new URLSearchParams('filter=needs-you&limit=100'),
    );
    expect(unchanged.changed).toBe(false);
    expect(unchanged.search).toBe('?filter=needs-you&limit=100');
  });
});

describe('proxy (CK-1, CK-13)', () => {
  it('answers a legacy underscore address with a 301 to the hyphenated form', () => {
    const request = new NextRequest('https://www.trypigeon.app/inbox/how_to');
    const response = proxy(request);
    expect(response).toBeInstanceOf(NextResponse);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://www.trypigeon.app/inbox/how-to');
  });

  it('answers a legacy filter value with a 301 to the hyphenated query', () => {
    const request = new NextRequest('https://www.trypigeon.app/inbox/all?filter=needs_you');
    const response = proxy(request);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      'https://www.trypigeon.app/inbox/all?filter=needs-you',
    );
  });

  it('canonicalizes before the sign-in guard, so a signed-out legacy address redirects to sign-in with the canonical next', () => {
    const request = new NextRequest('https://www.trypigeon.app/inbox/needs_a_human/conv-1');
    const response = proxy(request);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      'https://www.trypigeon.app/inbox/needs-a-human/conv-1',
    );
  });

  it('still guards a signed-out visitor on an already-canonical address', () => {
    const request = new NextRequest('https://www.trypigeon.app/inbox/all');
    const response = proxy(request);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'https://www.trypigeon.app/sign-in?next=%2Finbox%2Fall',
    );
  });
});
