import { describe, expect, it } from 'vitest';

import { trustedOriginsFor } from './index';

describe('trustedOriginsFor', () => {
  it('trusts the apex origin alongside the derived app url (S-6)', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://pigeon.vercel.app',
    });
    expect(origins).toContain('https://pigeon.vercel.app');
    expect(origins).toContain('https://trypigeon.app');
  });

  it('does not trust www — it is redirected to the apex at the edge (S-6)', () => {
    const origins = trustedOriginsFor({
      appEnv: 'production',
      appUrl: 'https://pigeon.vercel.app',
    });
    expect(origins).not.toContain('https://www.trypigeon.app');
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
