import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The phone sheets' scroll lock is a contract between two halves that must
 * never drift apart: PhoneFrame toggles the `pg-sheet-lock` class on <html>
 * for every sheet (Pages, Find, Menu) while one is open, and shell.css
 * answers it inside the phone media query by locking the document scroll.
 * The answer prototype's sheet states render the page behind a sheet inert
 * (its body carries `pointer-events: none`), so an open menu is modal: the
 * page behind cannot scroll and the sheet scrolls internally. These
 * assertions hold both halves to that contract so it cannot silently
 * regress.
 */

const css = readFileSync(path.join(import.meta.dirname, 'shell.css'), 'utf8');
const frame = readFileSync(path.join(import.meta.dirname, 'PhoneFrame.tsx'), 'utf8');

/** The one media query the phone frame's bars, dock, scrim and sheets live in. */
function phoneQueryBody(): string {
  const match = /@media \(max-width: 799px\) \{/.exec(css);
  expect(match, 'the phone media query exists in shell.css').toBeTruthy();
  const start = match!.index + match![0].length;
  let depth = 1;
  let end = start;
  for (let i = start; depth > 0; i += 1) {
    const ch = css[i];
    if (ch === '{') depth += 1;
    if (ch === '}') depth -= 1;
    end = i;
  }
  return css.slice(start, end);
}

describe('the phone sheet scroll lock', () => {
  it('locks the document scroll inside the phone media query only', () => {
    const phone = phoneQueryBody();
    expect(phone).toContain('html.pg-sheet-lock');
    expect(phone).toContain('overflow: hidden');
    // The lock answers raw scroll chaining to the background, not just
    // wheel scrolls: the overscroll behavior is bound too.
    expect(phone).toContain('overscroll-behavior: none');
    // Desktop never opens a sheet; the lock must not leak out of the
    // phone widths and freeze the desktop document.
    const outsidePhone = css.replace(phone, '');
    expect(outsidePhone).not.toContain('pg-sheet-lock');
  });

  it('is toggled by PhoneFrame for every sheet, on open and every close path', () => {
    // One effect keyed on the sheet state covers open, close, Escape,
    // navigation and unmount at once — no per-button wiring to forget.
    expect(frame).toMatch(/useEffect\(\(\) => \{\s*if \(!sheet\) return;/);
    expect(frame).toContain("document.documentElement.classList.add('pg-sheet-lock')");
    expect(frame).toContain("document.documentElement.classList.remove('pg-sheet-lock')");
  });
});
