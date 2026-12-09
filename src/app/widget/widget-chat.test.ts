/**
 * The widget's refusal screens and its always-available escalation, pinned
 * at the component because both drift rows came from rendered state, not
 * logic: the not-allowed screen used to borrow the no-key words (C-10),
 * and "Talk to a person" used to be disabled in the open-empty state,
 * against customer.html's "Choose Talk to a person at any time."
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { WidgetChat, replyToastCopy } from './WidgetChat';

function render(
  authorization:
    | {
        allowed: true;
      }
    | {
        allowed: false;
        reason: 'not_set_up' | 'not_allowed';
      },
): string {
  return renderToStaticMarkup(createElement(WidgetChat, { authorization, widgetKey: 'wk-test' }));
}

describe('the widget refusal screens (C-10)', () => {
  it('keeps the no-key words when the connector key is missing', () => {
    const html = render({ allowed: false, reason: 'not_set_up' });
    expect(html).toContain('This chat is not set up');
    expect(html).toContain('The site’s chat cannot start right now. Try again later.');
    expect(html).not.toContain('Chat is not available on this site');
  });

  it('shows the not-allowed words for a site the team has not allowed', () => {
    const html = render({ allowed: false, reason: 'not_allowed' });
    expect(html).toContain('Chat is not available on this site');
    expect(html).toContain('Contact the team another way.');
    expect(html).not.toContain('This chat is not set up');
    expect(html).not.toContain('Try again later');
  });

  // The host launcher hides itself while the panel is open, so without a
  // close control a refused visitor could only reload the page. The close
  // control is a build-owner-directed divergence from customer.html's C-10
  // states, which draw none.
  it('renders the same Close as the chat on the no-key screen', () => {
    const html = render({ allowed: false, reason: 'not_set_up' });
    expect(html).toContain('class="pg-widget-close"');
    expect(html).toContain('aria-label="Close chat"');
  });

  it('renders the same Close as the chat on the not-allowed screen', () => {
    const html = render({ allowed: false, reason: 'not_allowed' });
    expect(html).toContain('class="pg-widget-close"');
    expect(html).toContain('aria-label="Close chat"');
  });
});

describe('"Talk to a person" (C-8)', () => {
  it('is enabled in the open-empty state', () => {
    const html = render({ allowed: true });
    const button = html.match(/<button[^>]*>Talk to a person<\/button>/);
    expect(button, 'the Talk to a person button must render').toBeTruthy();
    expect(button![0]).not.toContain('disabled');
  });

  it('carries the empty state the prototype reads against', () => {
    const html = render({ allowed: true });
    expect(html).toContain('Ami answers first. Choose Talk to a person at any time.');
  });
});

describe('the reply toast words (the checker\u2019s row H, W-39 at the widget)', () => {
  it('reads the neutral line for a reply that carried no refund', () => {
    expect(replyToastCopy(false)).toBe('Sent');
  });

  it('reads the refund words only when the reply carried the approved refund', () => {
    expect(replyToastCopy(true)).toBe('Sent, and the refund is on its way');
  });

  it('keeps every visitor-facing apostrophe curly (Q-10)', () => {
    const html = render({ allowed: true });
    // React escapes a straight apostrophe as &#x27; in markup, so the
    // escaped form is what a straight apostrophe in the copy would show
    // as; the curly one renders literally.
    expect(html).not.toContain('&#x27;');
    expect(html).toContain('Bird Seed’s AI agent. A person is one tap away.');
    expect(html).toContain('Something isn’t working');
  });
});
