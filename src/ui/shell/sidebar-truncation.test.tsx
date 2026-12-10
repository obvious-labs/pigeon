import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import { Sidebar } from './Sidebar';

/**
 * The build owner's Dec 10 directive (screenshot fl_qohEtwp3): at the
 * sidebar's real width the seed's long hole names ("Feature request",
 * "Needs a human", "Kind words") wrapped to two lines and "No mail yet"
 * wrapped beside them — ragged rows, counts misaligned, row height varying
 * hole to hole. The Sidebar item pattern's rule: the name truncates on one
 * line with an ellipsis, the count (or "No mail yet") never wraps — one
 * right-aligned line — and the row height is fixed across all rows.
 *
 * The truncation is visual only: the full name stays in the link's own
 * words (the accessible name — WCAG 2.5.3, never an aria-label override,
 * which sidebar-accessible-names.test.tsx pins) and `title` surfaces it on
 * hover. These tests pin the structure and the CSS that carry the rule.
 */

const liveCounts = {
  inboxOpen: 61,
  holes: [
    { id: 'h1', name: 'Feature request', slug: 'feature-request', open: 0, amiMayDraft: true },
    { id: 'h2', name: 'Urgent', slug: 'urgent', open: 2, amiMayDraft: true },
  ],
  flocksInAir: 3,
  amiDrafts: 6,
  connectorsConnected: 1,
  connectorsTotal: 6,
  amiAnsweredToday: 38,
  amiPaused: false,
};

/** The pattern's stylesheet, read from the design system's component copy. */
const sideItemCss = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../../design/system/components/side-item.css',
  ),
  'utf8',
);

describe('the Sidebar item truncation rule (long names beside counts)', () => {
  test('every row renders its name in a pg-side-name span carrying the full name as title', () => {
    const markup = renderToStaticMarkup(
      <Sidebar activeView="inbox" onSignOut={async () => {}} counts={liveCounts} />,
    );
    // The seed's widest name, live: the span is the truncation element and
    // `title` carries the full name for hover.
    expect(markup).toContain('class="pg-side-name" title="Feature request"');
    expect(markup).toContain('Feature request');
    // The count axis is one element, whatever its words: "No mail yet" and
    // the bare count render identically (one pg-count span, no per-row
    // special casing).
    expect(markup).toContain('No mail yet');
  });

  test('the pattern CSS truncates the name and pins the count to one line', () => {
    // The name: one line, ellipsis at the row width.
    const nameRule = /\.pg-side-item \.pg-side-name \{[^}]*\}/.exec(sideItemCss)?.[0];
    expect(nameRule, 'the pattern styles .pg-side-name').toBeTruthy();
    expect(nameRule).toContain('white-space: nowrap');
    expect(nameRule).toContain('text-overflow: ellipsis');
    expect(nameRule).toContain('overflow: hidden');
    expect(nameRule).toContain('min-width: 0');
    // The count: never wraps, never shrinks, right-aligned.
    const countRule = /\.pg-side-item \.pg-count \{[^}]*\}/.exec(sideItemCss)?.[0];
    expect(countRule, 'the pattern styles .pg-count').toBeTruthy();
    expect(countRule).toContain('white-space: nowrap');
    expect(countRule).toContain('flex: 0 0 auto');
    // The row height is fixed by min-height, not content: the flex row may
    // not grow with a wrapped name because nothing in the row may wrap.
    expect(sideItemCss).toMatch(/\.pg-side-item \{[^}]*min-height: var\(--control-height\)/);
    expect(sideItemCss).toMatch(
      /\.pg-side-item--hole \{[^}]*min-height: var\(--control-height-sm\)/,
    );
  });
});
