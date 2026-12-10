/**
 * The widget error boundary rendered server-side like the other UI tests:
 * a visitor inside the iframe must see a styled screen with the retry
 * (woc_er2), never bare HTML.
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@design/components/Button', () => ({
  Button: ({ onClick, children }: { onClick?: () => void; children: ReactNode }) => (
    <button type="button" data-testid="reset" onClick={onClick}>
      {children}
    </button>
  ),
}));

import WidgetError from './error';

const boom = Object.assign(new Error('render failed'), { digest: 'd1g3st' });

describe('widget error boundary', () => {
  it('renders inside the widget panel with the same Close as the chat (R-1)', () => {
    const html = renderToStaticMarkup(<WidgetError error={boom} reset={() => {}} />);
    // R-1: the outage screen drew over the host page with no panel and no
    // close. It now carries the widget's own panel chrome and the chat's
    // close control, so the visitor can dismiss a broken chat.
    expect(html).toContain('class="pg-widget"');
    expect(html).toContain('class="pg-widget-hd"');
    expect(html).toContain('class="pg-widget-close"');
    expect(html).toContain('aria-label="Close chat"');
  });

  it('names the failure and offers Refresh, without the digest or cause', () => {
    const html = renderToStaticMarkup(<WidgetError error={boom} reset={() => {}} />);
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Refresh to try again. Your message was not lost.');
    expect(html).toContain('data-testid="reset"');
    expect(html).not.toContain('d1g3st');
    expect(html).not.toContain('render failed');
  });

  it('renders the reset affordance without firing it', () => {
    let retried = false;
    renderToStaticMarkup(
      <WidgetError
        error={boom}
        reset={() => {
          retried = true;
        }}
      />,
    );
    expect(retried).toBe(false);
  });
});
