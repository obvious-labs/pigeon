/**
 * The (app) 404 rendered server-side like the other UI tests: the Q-8
 * words and the way back to the inbox are what can drift.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import AppNotFound from './not-found';

describe('(app) not-found boundary', () => {
  it('says the page is not here with the way back to the inbox, word for word', () => {
    const html = renderToStaticMarkup(<AppNotFound />);
    expect(html).toContain('That page isn’t here');
    expect(html).toContain('The link may be old, or the page was moved.');
    expect(html).toContain('Back to the inbox');
    expect(html).toContain('href="/inbox/all"');
  });

  it('renders the 404 as a whole page (h1), not an inline note', () => {
    const html = renderToStaticMarkup(<AppNotFound />);
    expect(html).toContain('<h1');
  });
});
