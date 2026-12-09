/**
 * The global error boundary rendered server-side like the other UI tests:
 * it must own its own html and body (it renders when the root layout
 * cannot) and always offer the retry.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import GlobalError from './global-error';

const boom = Object.assign(new Error('layout failed'), { digest: 'd1g3st' });

describe('global error boundary', () => {
  it('owns its own html and body and offers Try again', () => {
    const html = renderToStaticMarkup(<GlobalError error={boom} reset={() => {}} />);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<body>');
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Try again');
  });
});
