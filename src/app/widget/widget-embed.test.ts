// The embed script's contract (C-6), pinned the same way widget-page.test.ts
// pins the page's CSS: the file is dependency-free plain JS in public/, so a
// structural test asserts the words and attributes the prototypes and the
// API contract name. A broken launcher — a renamed aria-label, a missing
// data-key read, a widget path that 404s — fails here before a checker walks.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const script = readFileSync(new URL('../../../public/widget.js', import.meta.url), 'utf8');

describe('public/widget.js (the embed snippet)', () => {
  it('renders the prototype launcher: Chat with us, 56 px, expanded state', () => {
    // customer.html#chat-widget-launcher: aria-label, aria-expanded, 56 px.
    expect(script).toContain("'Chat with us'");
    expect(script).toContain('aria-expanded');
    expect(script).toContain('width:56px;height:56px');
  });

  it('opens the /widget iframe with the snippet key', () => {
    // connect.html snippet: src=".../widget.js" data-key="...".
    expect(script).toContain("WIDGET_PATH = '/widget'");
    expect(script).toContain("getAttribute('data-key')");
    expect(script).toContain('encodeURIComponent(key)');
  });

  it('stays above the host page and hides the launcher while open', () => {
    expect(script).toContain('2147483000');
    expect(script).toContain("next ? 'none' : 'flex'");
  });

  it('accepts the chat page close message from the widget origin only', () => {
    expect(script).toContain("'pigeon-widget:close'");
    expect(script).toContain('event.origin !== origin');
  });
});
