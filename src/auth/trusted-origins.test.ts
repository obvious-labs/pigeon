import { describe, expect, it } from 'vitest';

import { trustedOriginsFor } from './index';

describe('trustedOriginsFor', () => {
  it('trusts the canonical production domains alongside the derived app url', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://pigeon.vercel.app',
    });
    expect(origins).toContain('https://pigeon.vercel.app');
    expect(origins).toContain('https://trypigeon.app');
    expect(origins).toContain('https://www.trypigeon.app');
  });

  it('trusts only the derived app url outside production', () => {
    expect(
      trustedOriginsFor({ appEnv: 'preview', appUrl: 'https://pigeon-git-feat.vercel.app' }),
    ).toEqual(['https://pigeon-git-feat.vercel.app']);
    expect(trustedOriginsFor({ appEnv: 'sandbox', appUrl: 'http://localhost:3000' })).toEqual([
      'http://localhost:3000',
    ]);
  });
});
