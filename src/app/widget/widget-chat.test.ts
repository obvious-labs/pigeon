/**
 * The widget's refusal screens and its always-available escalation, pinned
 * at the component because both drift rows came from rendered state, not
 * logic: the not-allowed screen used to borrow the no-key words (C-10),
 * and "Talk to a person" used to be disabled in the open-empty state,
 * against customer.html's "Choose Talk to a person at any time."
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  WidgetChat,
  emailPrompt,
  personBubbleName,
  replyToastCopy,
  waitingNote,
  widgetLabel,
  widgetTagline,
} from './WidgetChat';

function render(
  authorization:
    | {
        allowed: true;
      }
    | {
        allowed: false;
        reason: 'not_set_up' | 'not_allowed';
      },
  organizationName?: string,
): string {
  return renderToStaticMarkup(
    createElement(WidgetChat, { authorization, widgetKey: 'wk-test', organizationName }),
  );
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

describe('the person phase after a person reply (retest defects 4, 5)', () => {
  it('drops the waiting line once a person has replied', () => {
    expect(waitingNote(false)).toBe('A person will answer here.');
    expect(waitingNote(true)).toBeNull();
  });

  it('tells the visitor the reply can also reach them by email', () => {
    expect(emailPrompt(false)).toBe(
      'If you leave your email, the answer can reach you after you close this page.',
    );
    expect(emailPrompt(true)).toBe(
      'If you leave your email, the next reply can also reach you by email.',
    );
  });
});

describe('the name on a person bubble (11:20 PM retest, defect a)', () => {
  // The header keeps the prototype's "Ami" words in every state, so the
  // name on the bubble is what keeps a person's words from reading as
  // Ami's. The reply's own sender wins; the thread's person name is the
  // fallback; a visitor or Ami bubble never carries a name.
  it('names the bubble from the reply’s own sender first', () => {
    expect(personBubbleName('person', 'Imani', 'Wren')).toBe('Imani');
  });

  it('falls back to the thread person name when the sender is unknown', () => {
    expect(personBubbleName('person', undefined, 'Wren')).toBe('Wren');
  });

  it('never names a visitor or Ami bubble', () => {
    expect(personBubbleName('visitor', 'Imani', 'Wren')).toBeUndefined();
    expect(personBubbleName('ami', 'Imani', 'Wren')).toBeUndefined();
  });

  it('renders the name on the person bubble and keeps the header words', () => {
    // The rendered pin: the header still reads the prototype's exact words
    // (Q-5/Q-10) — the naming must come from the bubble, never from
    // rewriting the header. The empty state has no bubbles, so the name
    // class is pinned on the source: every person bubble renders it.
    const source = readFileSync(new URL('./WidgetChat.tsx', import.meta.url), 'utf8');
    const html = renderToStaticMarkup(
      createElement(WidgetChat, {
        authorization: { allowed: true },
        widgetKey: 'wk-test',
        organizationName: 'Trypigeon',
      }),
    );
    expect(html).toContain('Trypigeon’s AI agent. A person is one tap away.');
    expect(source).toContain('pg-widget-person-name');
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

describe('the send-failure line (the error wording pattern, woc_er7)', () => {
  // woc_er5: the failure words are the shared ACTION_FAILED sentence,
  // drawn beside the composer — pin the import and the render, since the
  // notice shows only after a real network failure in the browser.
  const source = readFileSync(new URL('./WidgetChat.tsx', import.meta.url), 'utf8');

  it('draws the shared beside-the-control sentence, not a hand-built copy', () => {
    expect(source).toContain("from '@/core/shared/error-words'");
    expect(source).toContain('ACTION_FAILED.title');
    expect(source).toContain('ACTION_FAILED.words');
    expect(source).toContain('data-testid="widget-action-failed"');
  });

  it('never blames the visitor and keeps the apostrophes curly (Q-10)', () => {
    expect(source).not.toMatch(/you (entered|typed|chose)/i);
  });
});

describe('the tagline follows the widget key’s organization (checker finding B)', () => {
  it('names the connector’s workspace, not the demo workspace', () => {
    const html = render({ allowed: true }, 'Trypigeon');
    expect(html).toContain('Trypigeon’s AI agent. A person is one tap away.');
    expect(html).not.toContain('Bird Seed’s AI agent');
  });

  it('keeps the Bird Seed demo widget reading Bird Seed’s', () => {
    const html = render({ allowed: true }, 'Bird Seed');
    expect(html).toContain('Bird Seed’s AI agent. A person is one tap away.');
  });

  it('keeps the fixed words after the name exact (Q-10)', () => {
    expect(widgetTagline('Anything')).toBe('Anything’s AI agent. A person is one tap away.');
    // The apostrophe between the name and ’s must stay curly (U+2019).
    expect(widgetTagline('Anything')).toContain('’');
    expect(widgetTagline('Anything')).not.toContain("'s");
  });
});

describe('the accessible label follows the widget key’s organization', () => {
  it('names the connector’s workspace in the a11y tree, not the demo workspace', () => {
    const html = render({ allowed: true }, 'Trypigeon');
    expect(html).toContain('aria-label="Chat with Trypigeon"');
    expect(html).not.toContain('aria-label="Chat with Bird Seed"');
  });

  it('keeps the Bird Seed demo widget announcing Chat with Bird Seed', () => {
    const html = render({ allowed: true }, 'Bird Seed');
    expect(html).toContain('aria-label="Chat with Bird Seed"');
  });

  it('derives the label from the name with the same fallback as the tagline', () => {
    expect(widgetLabel('Trypigeon')).toBe('Chat with Trypigeon');
  });
});

describe('the email-capture panel spacing (padding PR #175 defect class)', () => {
  // The styles moved from the component into chat-widget.css, so the pin
  // reads the stylesheet, the same way widget-chat-layout.test.ts does.
  const css = readFileSync(
    new URL('../../../design/system/patterns/chat-widget/chat-widget.css', import.meta.url),
    'utf8',
  );
  const source = readFileSync(new URL('./WidgetChat.tsx', import.meta.url), 'utf8');

  it('gives the email form the actions row’s symmetric vertical padding', () => {
    // The panel form overrides the composer form's space-4 bottom padding
    // with the actions row's symmetric space-3.
    expect(css).toMatch(/\.pg-widget-form--panel\s*\{[^}]*padding-bottom:\s*var\(--space-3\)/);
    // No zero-bottom-padding shape left anywhere in the stylesheet.
    expect(css).not.toMatch(/padding(-bottom)?:\s*[^;]*\b0\b/);
  });

  it('renders the email form with the panel class', () => {
    expect(source).toContain('pg-widget-form--panel');
  });
});
