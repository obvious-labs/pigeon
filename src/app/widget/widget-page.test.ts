// Regression test for the widget's word spacing (C-6): the widget page must
// set the design system's body font. Without it the page inherits Tailwind
// preflight's fallback stack, whose trailing emoji font resolves the space
// glyph at ~1.25em — words spread across the full line width on every text
// surface (header, bubbles, starters, handoff, email fallback, refusals),
// reading as justified text. The prototype sets body { font-family:
// var(--font-body) } (customer.html); site.css and sign-in.css carry the
// same rule for their route groups.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('widget-page.css', () => {
  it('sets the body font so word spacing resolves from Inter, not the emoji fallback', () => {
    const css = readFileSync(new URL('./widget-page.css', import.meta.url), 'utf8');
    const bodyRule = css.match(/html,\s*\nbody\s*\{[^}]*\}/);
    expect(bodyRule, 'the html, body rule must exist').toBeTruthy();
    expect(bodyRule![0]).toMatch(/font-family:\s*var\(--font-body\)/);
  });
});
