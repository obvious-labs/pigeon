import { describe, expect, it } from 'vitest';

import { isWidgetStarterTap, WIDGET_STARTERS } from './widget-starters';

describe('isWidgetStarterTap', () => {
  it('recognizes every starter verbatim and with stray whitespace', () => {
    for (const starter of WIDGET_STARTERS) {
      expect(isWidgetStarterTap(starter)).toBe(true);
      expect(isWidgetStarterTap(`  ${starter} `)).toBe(true);
    }
  });

  it('counts a sentence that merely resembles a starter as written', () => {
    expect(isWidgetStarterTap('I have a question about billing, actually two')).toBe(false);
    expect(isWidgetStarterTap('i HAVE A QUESTION ABOUT BILLING')).toBe(false);
    expect(isWidgetStarterTap('the mobile app crashes on launch')).toBe(false);
  });
});
