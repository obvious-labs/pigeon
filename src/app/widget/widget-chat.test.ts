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

import { WidgetChat } from './WidgetChat';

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
    expect(html).toContain('The site&#x27;s chat cannot start right now. Try again later.');
    expect(html).not.toContain('Chat is not available on this site');
  });

  it('shows the not-allowed words for a site the team has not allowed', () => {
    const html = render({ allowed: false, reason: 'not_allowed' });
    expect(html).toContain('Chat is not available on this site');
    expect(html).toContain('Contact the team another way.');
    expect(html).not.toContain('This chat is not set up');
    expect(html).not.toContain('Try again later');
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
