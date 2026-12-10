import { describe, expect, it } from 'vitest';

import { trustedOriginsFor } from './index';

describe('trustedOriginsFor', () => {
  it('trusts exactly the derived app url plus the canonical apex in production (S-6)', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://pigeon.vercel.app',
      authTrustedOrigins: [],
    });
    // Pinned exactly: a served host must be trusted, and a host the app no
    // longer serves must never sneak back in (todo_EtYEkTOx).
    expect(origins).toEqual(['https://pigeon.vercel.app', 'https://trypigeon.app']);
  });

  it('does not trust mail.trypigeon.app — the Vercel domain was removed (Dec 10)', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://trypigeon.app',
      authTrustedOrigins: [],
    });
    expect(origins).not.toContain('https://mail.trypigeon.app');
  });

  it('does not trust www — it is redirected to the apex at the edge (S-6)', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://pigeon.vercel.app',
      authTrustedOrigins: [],
    });
    expect(origins).not.toContain('https://www.trypigeon.app');
  });

  it('appends the env override and dedupes it against the coded origins', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://trypigeon.app',
      // Parsed by parseTrustedOrigins (trailing slash normalized there).
      authTrustedOrigins: ['https://preview.trypigeon.app'],
    });
    // appUrl and the apex collapse into one entry; the real extra host lands.
    expect(origins).toEqual(['https://trypigeon.app', 'https://preview.trypigeon.app']);
  });

  it('trusts the derived app url plus the override outside production', () => {
    expect(
      trustedOriginsFor({
        appEnv: 'preview',
        appUrl: 'https://pigeon-git-feat.vercel.app',
        authTrustedOrigins: [],
      }),
    ).toEqual(['https://pigeon-git-feat.vercel.app']);
    expect(
      trustedOriginsFor({
        appEnv: 'sandbox',
        appUrl: 'http://localhost:3000',
        authTrustedOrigins: [],
      }),
    ).toEqual(['http://localhost:3000']);
    expect(
      trustedOriginsFor({
        appEnv: 'preview',
        appUrl: 'https://pigeon-git-feat.vercel.app',
        authTrustedOrigins: ['https://preview.trypigeon.app'],
      }),
    ).toEqual(['https://pigeon-git-feat.vercel.app', 'https://preview.trypigeon.app']);
  });
});
