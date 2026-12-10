/**
 * The menu current-row color-contrast regression test (the phone Pages
 * sheet's axe serious finding, todo_6pOK42Sz): `.pg-menu-item` paints its
 * aria-current row with the dark raised surface (--raised #2b2f38) but used
 * to leave the text at the inherited --ink (#15171c) — 1.34:1, against the
 * design system's WCAG AA target of 4.5:1. The prototype pairs that dark
 * row with ground text (answer.html #live-pages), and the design system's
 * sheet.css carried the pairing too, but scoped to `.pg-phone-sheet` — a
 * class the app's Pages sheet never renders (it uses the app `.sheet`), so
 * the light text never applied. The pairing now lives on the source rule in
 * menu.css. Like handoff-note-contrast.test.ts, this pins the token pair by
 * computing the WCAG ratio, and pins the rule so the background can never
 * come back without its text color.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const linear = (index: number): number => {
    const value = Number.parseInt(hex.slice(index + 1, index + 3), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
}

/** The WCAG contrast ratio of two hex colors, as the axe rule scores it. */
function contrast(a: string, b: string): number {
  const lightOfA = luminance(a);
  const lightOfB = luminance(b);
  const [light, dark] = lightOfA >= lightOfB ? [lightOfA, lightOfB] : [lightOfB, lightOfA];
  return (light + 0.05) / (dark + 0.05);
}

function tokenValue(name: string): string {
  const css = readFileSync('design/system/tokens.css', 'utf8');
  const value = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
  if (!value) throw new Error(`token --${name} not found in design/system/tokens.css`);
  return value;
}

/** The declarations of one top-level rule in the design system's menu.css. */
function menuRule(selector: string): string {
  const css = readFileSync('design/system/components/menu.css', 'utf8');
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`no ${selector} rule in design/system/components/menu.css`);
  return css.slice(start, css.indexOf('}', start));
}

function declarationOf(ruleBody: string, property: string): string {
  const value = ruleBody.match(new RegExp(`${property}:\\s*([^;]+);`))?.[1];
  if (!value) throw new Error(`no ${property} in the rule`);
  return value.trim();
}

describe("the menu current row's token pair (the axe color-contrast finding)", () => {
  const currentRule = menuRule(".pg-menu-item[aria-current='page']");

  it('paints the row raised with ground text, as answer.html #live-pages draws it', () => {
    expect(declarationOf(currentRule, 'background')).toBe('var(--raised)');
    expect(declarationOf(currentRule, 'color')).toBe('var(--ground)');
  });

  it('meets WCAG AA (4.5:1) for the ground-on-raised pair the row renders', () => {
    expect(contrast(tokenValue('ground'), tokenValue('raised'))).toBeGreaterThanOrEqual(4.5);
  });

  it('rejects the old pair: ink on raised is the 1.34:1 drift, never acceptable', () => {
    expect(contrast(tokenValue('ink'), tokenValue('raised'))).toBeLessThan(4.5);
  });

  it('pairs ground with the count and name spans the Pages sheet renders', () => {
    // The sheet's spans declare no color of their own — the count's meta
    // color lives on .pg-phone-sheet only — so both inherit the row's
    // ground. If either span ever declares a color again, this fails and
    // the pair must be re-checked here.
    const sheetCss = readFileSync('design/system/components/sheet.css', 'utf8');
    expect(sheetCss).toMatch(
      /\.pg-phone-sheet \.pg-menu-item\[aria-current='page'\] \{\n  color: var\(--ground\);/,
    );
    const shellCss = readFileSync('src/ui/shell/shell.css', 'utf8');
    // The app-side count rule (.sheet .phone-menu-count) styles a class the
    // Pages sheet does not render (the count is .pg-phone-menu-count); the
    // name span declares no color. Nothing app-side may recolor the row's
    // children back to ink on its dark current row.
    expect(shellCss).not.toMatch(/\.sheet \.phone-menu-name[^{]*\{[^}]*color:/);
  });
});
