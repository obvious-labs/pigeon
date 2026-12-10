import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { ConversationRow } from '@design/patterns/inbox/conversation-row/ConversationRow';
import { Sidebar } from './Sidebar';

/**
 * WCAG 2.5.3 (axe `label-content-name-mismatch`, serious): a link's
 * accessible name must contain its visible text. The app-frame sidebar and
 * queue links used to fail it — their aria-labels ("Inbox, 61 open",
 * "Nell Abara in Billing. … Yesterday.") reordered and renamed the words
 * the link renders ("Inbox 61"). The fix is structural: these components
 * carry no aria-label at all, so the accessible name IS the visible text
 * and cannot drift from it.
 *
 * This guard pins that shape. If a future change adds an aria-label to a
 * sidebar or queue link, it must contain the link's rendered text —
 * rerun the axe rule rather than restyling the words here.
 */

const liveCounts = {
  inboxOpen: 61,
  holes: [{ id: 'h1', name: 'Bug', slug: 'bug', open: 12, amiMayDraft: true }],
  flocksInAir: 3,
  amiDrafts: 6,
  connectorsConnected: 6,
  connectorsTotal: 6,
  amiAnsweredToday: 38,
  amiPaused: false,
};

/** Every `<a …>…</a>` element in the rendered markup, with its tag and inner words. */
function anchors(markup: string): { tag: string; words: string }[] {
  return (markup.match(/<a\s[^>]*>[\s\S]*?<\/a>/g) ?? []).map((el) => ({
    tag: el.slice(0, el.indexOf('>')), // the opening tag
    words: el
      .slice(el.indexOf('>') + 1, el.lastIndexOf('</a>'))
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

describe('accessible names come from the visible words (WCAG 2.5.3)', () => {
  test('every sidebar link name contains its visible words, and SideItem never overrides', () => {
    for (const counts of [undefined, liveCounts]) {
      const markup = renderToStaticMarkup(
        <Sidebar activeView="inbox" onSignOut={async () => {}} counts={counts} />,
      );
      for (const anchor of anchors(markup)) {
        const label = /aria-label="([^"]*)"/.exec(anchor.tag)?.[1];
        // The words on the link must be speakable: any aria-label contains
        // the rendered text (the rule axe runs for WCAG 2.5.3).
        if (label) {
          expect(
            label.includes(anchor.words),
            `sidebar link "${anchor.words}" has name "${label}" (counts: ${counts ? 'live' : 'demo'})`,
          ).toBe(true);
        }
        // SideItem specifically must not override at all, so its name is
        // exactly the visible words and cannot drift (this is the shape
        // the fix landed: aria-labels like "Inbox, 61 open" over the
        // rendered "Inbox 61" failed axe label-content-name-mismatch).
        if (anchor.tag.includes('pg-side-item')) {
          expect(
            anchor.tag,
            `pg-side-item must not set aria-label (counts: ${counts ? 'live' : 'demo'})`,
          ).not.toContain('aria-label');
        }
      }
    }
  });

  test('no queue row overrides its visible text with an aria-label', () => {
    const markup = renderToStaticMarkup(
      <ConversationRow
        href="/inbox/bug/cnv-1"
        name="Nell Abara"
        time="10:36 AM"
        subject="I was charged twice this month"
        snippet="My invoice shows the same charge twice."
      />,
    );
    expect(anchors(markup).filter((a) => a.tag.includes('aria-label'))).toEqual([]);
    // The name's words really are on the link: they render as its text.
    expect(markup).toContain('Nell Abara');
    expect(markup).toContain('I was charged twice this month');
  });

  test('the Inbox link renders its visible words with no name override', () => {
    // The example from the finding: before, aria-label "Inbox, 61 open"
    // over visible text "Inbox 61"; now the words themselves are the name.
    const markup = renderToStaticMarkup(
      <Sidebar activeView="inbox" onSignOut={async () => {}} counts={liveCounts} />,
    );
    expect(markup).toMatch(/<a class="pg-side-item" href="\/inbox\/all"[^>]*>/);
    // The visible words render inside the truncation span (the Sidebar item
    // pattern's pg-side-name); the name is still the link's own words.
    expect(markup).toContain('<span class="pg-side-name" title="Inbox">Inbox</span>');
  });
});
