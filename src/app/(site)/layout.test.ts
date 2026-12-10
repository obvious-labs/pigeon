/**
 * AL-8 (Dec 10 audit): the home page's browser tab read "Pigeon · Pigeon" —
 * the (site) layout's plain title composes through the root template
 * (`%s · Pigeon`, PR #193), so the site name was applied twice. The layout
 * now pins an absolute title, the same shape as the #210 404 fix on
 * /inbox/{hole}: the pinned words bypass the template. Pins the metadata
 * object itself, since the title never appears in static markup.
 */
import { describe, expect, it } from 'vitest';

describe('the (site) layout tab title (AL-8)', () => {
  it('is the absolute words "Pigeon", not a template composition', async () => {
    const { metadata } = await import('./layout');
    expect(metadata.title).toEqual({ absolute: 'Pigeon' });
  });
});
