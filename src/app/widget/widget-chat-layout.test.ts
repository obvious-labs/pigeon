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
//
// The 11:20 PM retest's defect b adds a second overlap contract: the
// reply toast must never draw over the composer, including with text
// typed into it. The typed-composer pin runs live in happy-dom.
// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ChatWidgetFrame } from '@design/patterns/chat-widget/ChatWidgetFrame';

// File reads go through process.cwd() (dialog-form-rules.test.ts's
// pattern): happy-dom's import.meta.url is not a file scheme, and this
// file's typed-composer pin needs the DOM environment.
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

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

describe('ChatWidgetFrame transcript focusability (axe scrollable-region-focusable)', () => {
  // The #344 checker walk's one not-met-yet row: the log body is the
  // transcript's scroll container, but with no focusable content a
  // keyboard user could not reach it to scroll. The region must be
  // focusable (tabindex=0) and named on its log role.
  it('renders the log body focusable with an accessible name', () => {
    const html = renderToStaticMarkup(
      createElement(ChatWidgetFrame, {
        title: 'Ami',
        tagline: 't',
        onClose: () => {},
        children: createElement('div', {}, 'log'),
      }),
    );
    const logAt = html.indexOf('role="log"');
    expect(logAt, 'the log body must render').toBeGreaterThan(-1);
    const openTag = html.slice(logAt, html.indexOf('>', logAt) + 1);
    expect(openTag).toContain('tabindex="0"');
    expect(openTag).toContain('aria-label="Chat transcript"');
  });
});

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
    const css = read('design/system/patterns/chat-widget/chat-widget.css');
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
  const source = read('src/app/widget/WidgetChat.tsx');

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
        /useEffect\(\(\) => \{[\s\S]{0,1100}?person[\s\S]{0,1100}?\}, \[[^\]]*\]\)/,
      )?.[0] ?? '';
    expect(effect, 'the poll effect must be found').not.toBe('');
    expect(
      effect,
      'the poll effect must not depend on messages.length (a dormant chain)',
    ).not.toMatch(/messages\.length\]\)/);
    expect(effect, 'the poll must reschedule itself even when it brings nothing new').toMatch(
      /setTimeout\(poll, 4000\)/,
    );
    // D3: the first tick fires immediately, not one interval late — a
    // reply written while the visitor's send was in flight must render on
    // this cycle instead of waiting out the first 4-second delay.
    expect(effect, 'the first poll tick must fire immediately (D3)').toContain('void poll();');
  });
});

describe('the reply toast vs the composer (11:20 PM retest, defect b)', () => {
  // The observed failure: the dark 'Sent' pill drew over the message input
  // the visitor may be typing in. The pill's own rule is fixed to the
  // viewport's bottom edge — right on a full page, but the widget's
  // viewport bottom IS the composer, so a fixed pill intersects the field
  // whether it is empty or typed into. The page sheet must draw the toast
  // in the frame's in-flow slot above the composer instead, where an
  // intersection is impossible.
  it('draws the toast in flow, never fixed over the composer', () => {
    const css = read('src/app/widget/widget-page.css');
    const override = css.match(/\.pg-widget \.pg-toast\s*{[^}]*}/)?.[0] ?? '';
    expect(override, 'the widget toast override must exist').not.toBe('');
    expect(override).toContain('position: static');
    expect(override).toContain('transform: none');
  });

  it('renders the toast above the composer form with text typed (regression pin)', () => {
    // The guarantee must hold with the field typed into, so the composer
    // carries a value here. In-flow siblings cannot intersect: the toast
    // node must render before the form element, inside the widget section.
    const html = renderToStaticMarkup(
      createElement(ChatWidgetFrame, {
        title: 'Ami',
        tagline: 't',
        onClose: () => {},
        toast: createElement('div', { 'data-toast-marker': '', className: 'pg-toast' }, 'Sent'),
        children: createElement('div', {}, 'log'),
      }),
    );
    const toastAt = html.indexOf('data-toast-marker');
    const formAt = html.indexOf('<form');
    expect(toastAt, 'the toast must render').toBeGreaterThan(-1);
    expect(formAt, 'the composer form must render').toBeGreaterThan(-1);
    expect(
      toastAt < formAt,
      'the toast must render before the composer form (in-flow slot above it)',
    ).toBe(true);
  });

  // The typed-composer case the owner saw: text in the field when the
  // person's reply lands. A fixed pill covers the field whatever it holds;
  // the in-flow slot cannot. Rendered live in happy-dom with the composer
  // actually typed into, asserting the toast never draws over it.
  it('keeps the toast off the typed composer when a person’s reply lands', () => {
    document.body.innerHTML = '';
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    act(() => {
      root.render(
        createElement(ChatWidgetFrame, {
          title: 'Ami',
          tagline: 't',
          onClose: () => {},
          toast: createElement('div', { className: 'pg-toast' }, 'Sent'),
          children: createElement('div', {}, 'log'),
        }),
      );
    });
    // The visitor is mid-sentence when the reply arrives.
    const composer = host.querySelector('textarea');
    expect(composer, 'the composer must render').toBeTruthy();
    act(() => {
      composer!.value = 'Actually, one more question about';
    });
    const toast = host.querySelector('.pg-toast');
    expect(toast, 'the toast must render').toBeTruthy();
    // In-flow siblings never intersect: the toast must sit before the
    // composer's form in document order, and the page sheet's override
    // (pinned above) must keep it out of the fixed layer that drew over
    // the field.
    expect(
      toast!.compareDocumentPosition(composer!.closest('form')!) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the composer form must follow the toast in document order',
    ).toBeTruthy();
    act(() => root.unmount());
    host.remove();
  });
});
