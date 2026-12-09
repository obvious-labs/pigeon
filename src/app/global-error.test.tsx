/**
 * The global error boundary rendered server-side like the other UI tests:
 * it must own its own html and body (it renders when the root layout
 * cannot), stay minimally styled, and always offer both ways forward: the
 * retry and the way back to sign in (woc_er2).
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import GlobalError from './global-error';

const boom = Object.assign(new Error('layout failed'), { digest: 'd1g3st' });

describe('global error boundary', () => {
  it('owns its own html and body and offers Try again and Go to sign in', () => {
    const html = renderToStaticMarkup(<GlobalError error={boom} reset={() => {}} />);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<body');
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Try again');
    expect(html).toContain('Go to sign in');
    expect(html).toContain('href="/sign-in"');
    expect(html).not.toContain('d1g3st');
    expect(html).not.toContain('layout failed');
  });

  it('carries its own styling, so the failure never lands on bare HTML', () => {
    const html = renderToStaticMarkup(<GlobalError error={boom} reset={() => {}} />);
    expect(html).toContain('style=');
  });
});
