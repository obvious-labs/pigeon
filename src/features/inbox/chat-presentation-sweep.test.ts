/**
 * The chat presentation package's CSS contracts (the Dec 9 sweep, D-11,
 * D-12, D-18, D-20), pinned statically like inbox-layout-sweep.test.ts:
 * the cascade lives in stylesheets, so a render test cannot catch a
 * deleted rule — these pins can.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const rowCss = readFileSync(
  'design/system/patterns/inbox/conversation-row/conversation-row.css',
  'utf8',
);
const threadCss = readFileSync(
  'design/system/patterns/inbox/thread-message/thread-message.css',
  'utf8',
);
const inboxCss = readFileSync('src/features/inbox/inbox.css', 'utf8');
const draftCss = readFileSync('design/system/patterns/inbox/ami-draft/ami-draft.css', 'utf8');
const checkedCss = readFileSync('design/system/patterns/inbox/ami-checked/ami-checked.css', 'utf8');

describe('D-11: a chat row shows the first message once, on up to two lines', () => {
  it('wraps a solo subject on two lines and keeps snippet rows on one', () => {
    expect(rowCss).toMatch(/\.pg-row-subject--solo\s*{[^}]*-webkit-line-clamp:\s*2/);
    expect(rowCss).toMatch(/\.pg-row-subject--solo\s*{[^}]*white-space:\s*normal/);
    // The single-line cut stays for rows that have a snippet.
    expect(rowCss).toMatch(/\.pg-row-subject\s*{[^}]*white-space:\s*nowrap/);
  });

  it('collapses the snippet slot when a row renders none', () => {
    expect(rowCss).toMatch(/\.pg-row-snip:empty\s*{[^}]*display:\s*none/);
  });
});

describe("D-12: a row's chips share one wrapping row", () => {
  it('wraps the chip row and keeps the row height honest', () => {
    expect(rowCss).toMatch(/\.pg-row-chips\s*{[^}]*flex-wrap:\s*wrap/);
  });
});

describe('D-18: a URL in a message is a link the bubble wraps', () => {
  it('keeps overflow-wrap on the link, inside the bubble', () => {
    expect(threadCss).toMatch(/\.pg-msg-body a\s*{[^}]*overflow-wrap:\s*anywhere/);
  });

  it('lets every surface quoting message words shrink and break (the Dec 10 drift walk)', () => {
    // The handoff note quotes the visitor's message in its facts, on a
    // flex row — its paragraph is a flex item that must be allowed to
    // shrink below the URL's width and to break the run.
    expect(inboxCss).toMatch(/\.pg-handoff-note p\s*{[^}]*min-width:\s*0/);
    expect(inboxCss).toMatch(/\.pg-handoff-note p\s*{[^}]*overflow-wrap:\s*anywhere/);
    // Ami's draft body and the checked-facts card carry the same words.
    expect(draftCss).toMatch(/\.pg-draft-body\s*{[^}]*overflow-wrap:\s*anywhere/);
    expect(checkedCss).toMatch(/\.pg-checked > div span\s*{[^}]*min-width:\s*0/);
    expect(checkedCss).toMatch(/\.pg-checked > div span\s*{[^}]*overflow-wrap:\s*anywhere/);
  });
});

describe('D-20: the phone back link is a real target with its arrow', () => {
  it('is at least 44px tall and lays the arrow inline', () => {
    expect(inboxCss).toMatch(/\.pg-back\s*{[^}]*min-height:\s*var\(--control-height\)/);
    expect(inboxCss).toMatch(/\.pg-back\s*{[^}]*min-width:\s*44px/);
    expect(inboxCss).toMatch(/\.pg-back\s*{[^}]*align-items:\s*center/);
  });
});
