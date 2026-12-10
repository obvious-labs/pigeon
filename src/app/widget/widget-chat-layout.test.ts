// Regression test for the C-8 layout defect: the email-capture form drew
// over the message log on the widget's person phase. Two causes, both
// pinned here:
//
// 1. WidgetChat passed the email form as a child of ChatWidgetFrame, which
//    renders children inside the scrollable log body. The log wrapper's
//    min-height:0 let it shrink below its content when the trail outgrew
//    the body, and the wrapper's visible overflow painted over the form
//    stacked beneath it (the body never scrolled: shrunk wrapper + form
//    exactly filled it). The form now goes to the frame's reserved panel
//    slot, outside the scroll, and the wrapper carries no shrink license.
// 2. The frame must keep that contract: panel content renders after the
//    role="log" element closes, never inside it.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ChatWidgetFrame } from '@design/patterns/chat-widget/ChatWidgetFrame';

/** Position after the closing tag of the role="log" div (the scroll body). */
function logBodyEnd(html: string): number {
  const roleAttr = html.indexOf('role="log"');
  expect(roleAttr, 'the log body must render').toBeGreaterThan(-1);
  const openEnd = html.indexOf('>', roleAttr);
  let depth = 1;
  let i = openEnd + 1;
  while (depth > 0) {
    const nextOpen = html.indexOf('<div', i);
    const nextClose = html.indexOf('</div>', i);
    if (nextClose === -1) return -1;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      i = nextOpen + 4;
    } else {
      depth -= 1;
      i = nextClose + 6;
    }
  }
  return i;
}

describe('ChatWidgetFrame panel slot (C-8 overlap regression)', () => {
  it('renders panel content outside the role="log" element', () => {
    const html = renderToStaticMarkup(
      createElement(ChatWidgetFrame, {
        title: 'Ami',
        tagline: 't',
        onClose: () => {},
        panel: createElement('div', { 'data-panel-marker': '' }, 'panel'),
        children: createElement('div', { 'data-log-marker': '' }, 'log'),
      }),
    );
    const logEnd = logBodyEnd(html);
    const panelMarker = html.indexOf('data-panel-marker');
    const logMarker = html.indexOf('data-log-marker');
    expect(logEnd, 'the log element must close').toBeGreaterThan(logMarker);
    expect(
      panelMarker,
      'panel content must render after the log element closes, never inside it',
    ).toBeGreaterThan(logEnd);
  });

  it('keeps the log body the scroll container with a shrink license', () => {
    // The scroll license belongs to the body (min-height:0), not to the log
    // wrapper inside it: a shrinkable wrapper overdraws the panel beneath it.
    // The styles moved from the component into chat-widget.css, so both pins
    // now read the stylesheet.
    const css = readFileSync(
      new URL('../../../design/system/patterns/chat-widget/chat-widget.css', import.meta.url),
      'utf8',
    );
    const body = css.match(/\.pg-widget-body\s*{[^}]*}/)?.[0] ?? '';
    expect(body, 'the body rule must exist').not.toBe('');
    expect(body).toContain('overflow-y: auto');
    expect(body).toContain('min-height: 0');
    const log = css.match(/\.pg-widget-log\s*{[^}]*}/)?.[0] ?? '';
    expect(log, 'the log wrapper rule must exist').not.toBe('');
    expect(log, 'the log wrapper must not carry a shrink license (min-height: 0)').not.toContain(
      'min-height',
    );
  });
});

describe('WidgetChat email form placement (C-8 overlap regression)', () => {
  const source = readFileSync(new URL('./WidgetChat.tsx', import.meta.url), 'utf8');

  it('passes the email form through the frame panel slot, not the log children', () => {
    expect(source).toMatch(/panel=\{[\s\S]*?saveEmail/);
    // The form must not be a child of the frame: the children block ends
    // before </ChatWidgetFrame> with no form in it.
    const children = source.slice(
      source.lastIndexOf('      <div'),
      source.lastIndexOf('</ChatWidgetFrame>'),
    );
    expect(children).not.toContain('saveEmail');
  });

  it('gives the log wrapper no shrink license to overdraw the panel', () => {
    // The wrapper's own styles moved to chat-widget.css as .pg-widget-log;
    // the no-shrink-license pin there covers this regression.
    expect(source).toContain('pg-widget-log');
  });

  it('keeps the reply poll alive when no message changes (C-8)', () => {
    // The poll must reschedule itself for as long as the person phase
    // lasts. Keying the effect on messages.length let the chain die after
    // one empty poll, and a person's reply landing minutes later never
    // reached the chat until the visitor typed again.
    const effect =
      source.match(
        /useEffect\(\(\) => \{[\s\S]{0,900}?person[\s\S]{0,900}?\}, \[[^\]]*\]\)/,
      )?.[0] ?? '';
    expect(effect, 'the poll effect must be found').not.toBe('');
    expect(
      effect,
      'the poll effect must not depend on messages.length (a dormant chain)',
    ).not.toMatch(/messages\.length\]\)/);
    expect(effect, 'the poll must reschedule itself even when it brings nothing new').toMatch(
      /setTimeout\(poll, 4000\)/,
    );
  });
});
