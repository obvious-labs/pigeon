import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The Dec 9 design sweep's High layout findings (D-2, D-3, D-4) are CSS
 * contracts between the production nesting (.pg-inbox > .pg-inbox-list and
 * siblings) and the reference rules in the answer prototype
 * (design/system/reference/patterns/answer.css — .pg-shell-main:has(.pg-inbox)
 * > .pg-queue and the min-width 1252 column scrolls). The sweep found the
 * reference rule never matching the production nesting (D-4), the list
 * stretching the full width when nothing was open (D-2) and main scrolling
 * as one page (D-3). These assertions hold inbox.css to the reference's
 * shape so the nesting and the rules cannot drift apart again.
 */

const css = readFileSync(path.join(import.meta.dirname, 'inbox.css'), 'utf8');

/** The body of the first @media block matching the given query condition. */
function mediaBody(condition: string): string {
  const match = new RegExp(`@media \\(${condition}\\) \\{`).exec(css);
  if (!match) {
    throw new Error(`a @media (${condition}) block must exist in inbox.css`);
  }
  const start = match.index + match[0].length;
  let depth = 1;
  let end = start;
  for (let i = start; depth > 0; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') depth -= 1;
    end = i;
  }
  return css.slice(start, end);
}

describe('the inbox list column (D-2)', () => {
  it('fixes the column to the prototype width at desktop sizes, never full width', () => {
    // The old flex-grow spelling let the list stretch across the whole main
    // column whenever no conversation pane sat beside it (the D-2 sighting).
    // The fixed basis is the base rule, so every desktop size gets it.
    expect(css).toMatch(/\.pg-inbox-list\s*\{[^}]*flex:\s*0 0 var\(--inbox-list-min\)/);
    expect(css).not.toMatch(/\.pg-inbox-list\s*\{[^}]*flex:\s*1 1 var\(--inbox-list-min\)/);
  });

  it('always renders a pane beside the list on the queue page', () => {
    // The queue page renders the 'No conversation open' pane unconditionally
    // (the D-2 fix option the build owner allowed in place of auto-opening
    // the first conversation). Assert the page's markup contract.
    const page = readFileSync(
      path.join(import.meta.dirname, '../../app/(app)/inbox/[hole]/page.tsx'),
      'utf8',
    );
    expect(page).toContain('NO_CONVERSATION_OPEN');
    expect(page).not.toMatch(/rows\.length === 0 \?[\s\S]{0,200}NO_CONVERSATION_OPEN/);
  });

  it('hides the pane on the phone, where one pane shows at a time', () => {
    const phone = mediaBody('max-width: 799px');
    expect(phone).toMatch(/\.pg-inbox\[data-open='list'\] > \.pg-empty\s*\{[^}]*display:\s*none/);
  });
});

describe('the three columns scroll on their own (D-3)', () => {
  const wide = mediaBody('min-width: 1252px');

  it('locks .pg-inbox to the shell height and stops main scrolling as one page', () => {
    expect(wide).toMatch(/\.shell-main:has\(\.pg-inbox\)\s*\{[^}]*overflow:\s*hidden/);
    expect(wide).toMatch(/\.pg-inbox\s*\{[^}]*height:\s*100%/);
    expect(wide).toMatch(/\.pg-inbox\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(wide).toMatch(/\.pg-inbox\s*\{[^}]*overflow:\s*hidden/);
  });

  it('gives each column its own scroll with contained overscroll, per answer.css', () => {
    for (const column of ['.pg-inbox-list', '.pg-inbox-conversation', '.pg-inbox-details']) {
      expect(wide).toMatch(new RegExp(`${column}[\\s,][^}]*overflow-y:\\s*auto`));
      expect(wide).toMatch(new RegExp(`${column}[\\s,][^}]*overscroll-behavior:\\s*contain`));
    }
  });
});

describe('the list column padding (D-4)', () => {
  it('ports the reference queue padding to the production nesting, desktop only', () => {
    const desktop = mediaBody('min-width: 800px');
    // The reference: padding: var(--space-5) 0 0, side margins on everything
    // but the rows. The production rule must target .pg-inbox-list .pg-queue
    // — the reference's own selector never matched production's nesting.
    expect(desktop).toMatch(/\.pg-inbox-list \.pg-queue\s*\{[^}]*padding:\s*var\(--space-5\) 0 0/);
    expect(desktop).toMatch(
      /\.pg-inbox-list \.pg-queue > \*\s*\{[^}]*margin-inline:\s*var\(--space-5\)/,
    );
    expect(desktop).toMatch(
      /\.pg-inbox-list \.pg-queue > \.pg-queue-rows\s*\{[^}]*margin-inline:\s*0/,
    );
  });

  it('keeps the phone queue padding untouched by the desktop rules', () => {
    const phone = mediaBody('max-width: 799px');
    expect(phone).toMatch(/\.pg-inbox-list \.pg-queue\s*\{[^}]*padding:\s*var\(--space-4\)/);
  });
});
