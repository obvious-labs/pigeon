/**
 * The sidebar find panel's color-contrast regression test: the panel and its
 * empty state ("No matches" / "Try different words.") render on every page
 * (FindController sits in the app layout), but their color rules lived only
 * in src/features/inbox/inbox.css — imported by the inbox screens alone. On
 * any other page (Connectors was the walk that caught it) the texts inherited
 * the ink sidebar's ground color over the panel's white surface — two serious
 * axe color-contrast violations. The rules now live in the shared pattern's
 * side-find.css, which loads wherever the pattern renders. This pins the
 * colors to their one home and checks every pair against the design system's
 * WCAG AA target (4.5:1), the way handoff-note-contrast.test.ts does.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** WCAG relative luminance of a #rrggbb (or #rgb, expanded) color. */
function luminance(color: string): number {
  const hex =
    color.length === 4
      ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
      : color;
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
  const value = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)`))?.[1];
  if (!value) throw new Error(`token --${name} not found in design/system/tokens.css`);
  return value;
}

/** The declarations of one rule in a stylesheet. */
function rule(css: string, selector: string, file: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`no ${selector} rule in ${file}`);
  return css.slice(start, css.indexOf('}', start));
}

function declarationOf(ruleBody: string, property: string): string {
  const value = ruleBody.match(new RegExp(`${property}:\\s*([^;]+);`))?.[1];
  if (!value) throw new Error(`no ${property} in the rule`);
  return value.trim();
}

describe('the sidebar find panel surface (the axe color-contrast findings)', () => {
  const patternCss = readFileSync(
    'design/system/patterns/app-shell/side-find/side-find.css',
    'utf8',
  );
  const panelRule = rule(patternCss, '.pg-side-find-panel', 'the shared side-find.css');

  it('carries the panel colors in the shared pattern, not the inbox stylesheet alone', () => {
    // The panel renders on every page; the colors have to load with the
    // pattern or off-inbox pages draw sidebar text on the white surface.
    expect(declarationOf(panelRule, 'color')).toBe('var(--ink)');
    const spanRule = rule(patternCss, '.pg-find-empty span', 'the shared side-find.css');
    expect(declarationOf(spanRule, 'color')).toBe('var(--text-meta)');

    const inboxCss = readFileSync('src/features/inbox/inbox.css', 'utf8');
    expect(inboxCss).not.toContain('.pg-side-find-panel {');
    expect(inboxCss).not.toContain('.pg-find-empty');
  });

  it('meets WCAG AA (4.5:1) for every color pair the empty state renders', () => {
    // The panel sits on the white .pg-menu surface, and its texts are small
    // (14px and below at normal weight), so the AA target is 4.5:1.
    const surface = tokenValue('surface');
    expect(contrast(tokenValue('ink'), surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokenValue('text-meta'), surface)).toBeGreaterThanOrEqual(4.5);
  });
});
