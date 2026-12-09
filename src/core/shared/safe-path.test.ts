import { describe, expect, it } from 'vitest';

import { safeNextPath } from './safe-path';

/**
 * S-5: the one `next` guard both sign-in surfaces share. A safe value is a
 * same-site path starting with exactly one slash; everything else — most
 * importantly the scheme-relative and backslash-host forms a bare
 * startsWith('/') lets through — falls back to /inbox/all.
 */
describe('safeNextPath', () => {
  it('keeps ordinary same-site paths, including nested ones and query strings', () => {
    expect(safeNextPath('/inbox/all')).toBe('/inbox/all');
    expect(safeNextPath('/inbox/billing')).toBe('/inbox/billing');
    expect(safeNextPath('/feedback?note=3')).toBe('/feedback?note=3');
  });

  it('falls back to /inbox/all for scheme-relative URLs (//host)', () => {
    expect(safeNextPath('//evil.example')).toBe('/inbox/all');
    expect(safeNextPath('//evil.example/inbox')).toBe('/inbox/all');
  });

  it('falls back to /inbox/all for backslash-host forms', () => {
    expect(safeNextPath('/\\evil.example')).toBe('/inbox/all');
    expect(safeNextPath('\\\\evil.example')).toBe('/inbox/all');
  });

  it('falls back to /inbox/all for absolute URLs, bare text and empty values', () => {
    expect(safeNextPath('https://evil.example')).toBe('/inbox/all');
    expect(safeNextPath('javascript:alert(1)')).toBe('/inbox/all');
    expect(safeNextPath('inbox/all')).toBe('/inbox/all');
    expect(safeNextPath('')).toBe('/inbox/all');
  });

  it('keeps the bare root path — it is a same-site URL', () => {
    expect(safeNextPath('/')).toBe('/');
  });

  it('treats a missing parameter as the default landing path', () => {
    expect(safeNextPath(undefined)).toBe('/inbox/all');
    expect(safeNextPath(null)).toBe('/inbox/all');
  });
});
