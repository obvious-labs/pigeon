/**
 * The Q-bar color-contrast regression test: the handoff note's labels
 * ("The rule", "The facts", "Worth knowing") use dark-surface tokens
 * (--violet-on-dark, --dark-text-meta) that the prototype draws on an
 * --ink block (design/prototypes/handoff.html's .pg-handoff rule). The
 * app had dropped the block's surface, leaving those tokens on the light
 * page background — three serious axe color-contrast violations at both
 * widths. This pins the surface and checks every pair the note renders
 * against the design system's WCAG AA target (4.5:1).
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

/** The declarations of one top-level rule in the inbox stylesheet. */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`no ${selector} rule in src/features/inbox/inbox.css`);
  return css.slice(start, css.indexOf('}', start));
}

function declarationOf(ruleBody: string, property: string): string {
  const value = ruleBody.match(new RegExp(`${property}:\\s*([^;]+);`))?.[1];
  if (!value) throw new Error(`no ${property} in the rule`);
  return value.trim();
}

describe('the handoff note surface (the axe color-contrast findings)', () => {
  const inboxCss = readFileSync('src/features/inbox/inbox.css', 'utf8');
  const noteRule = rule(inboxCss, '.pg-handoff-note');

  it('sits on the ink surface with ground text, as handoff.html draws it', () => {
    expect(declarationOf(noteRule, 'background')).toBe('var(--ink)');
    expect(declarationOf(noteRule, 'color')).toBe('var(--ground)');
  });

  it('meets WCAG AA (4.5:1) for every color pair the note renders', () => {
    const ink = tokenValue('ink');
    // The labels are 14px normal weight, so the AA target is 4.5:1.
    expect(contrast(tokenValue('violet-on-dark'), ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokenValue('dark-text-meta'), ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokenValue('ground'), ink)).toBeGreaterThanOrEqual(4.5);
  });
});
