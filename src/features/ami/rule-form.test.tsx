/**
 * W-44's form regressions (T6 walk, 2026-12-09), pinned statically (the
 * suite renders with react-dom/server, no DOM):
 *
 * - The Add-rule button must be a real submit button. The design Button
 *   used to hard-code type="button", so pointer clicks never submitted the
 *   rule form while Enter did (the checker's finding).
 * - Every refusal has its own words: empty and two-sentence rules drew no
 *   refusal at all on the walked build.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { Button } from '@design/components/Button';
import {
  RuleEmptyError,
  RuleNotOneSentenceError,
  RuleTooLongError,
  ruleHasSecondSentence,
} from '@/core/ami/settings';

describe('the Add-rule submit button (W-44)', () => {
  it('a button marked type submit renders type="submit", so a pointer click submits', () => {
    const markup = renderToStaticMarkup(<Button type="submit">Add rule</Button>);
    expect(markup).toContain('type="submit"');
  });

  it('a button without a type stays type="button", the safe default', () => {
    const markup = renderToStaticMarkup(<Button>Pause Ami</Button>);
    expect(markup).toContain('type="button"');
    expect(markup).not.toContain('type="submit"');
  });
});

describe('the one-sentence rule check (W-44)', () => {
  it("accepts the prototype's one-sentence rules", () => {
    expect(ruleHasSecondSentence('Never offer a discount.')).toBe(false);
    expect(ruleHasSecondSentence('Always mention the docs link in replies about invites')).toBe(
      false,
    );
  });

  it('refuses two sentences with its own words', () => {
    expect(ruleHasSecondSentence('Never offer a discount. Always be kind.')).toBe(true);
    expect(new RuleNotOneSentenceError().message).toContain('more than one sentence');
  });

  it('does not mistake an abbreviation for a second sentence', () => {
    expect(ruleHasSecondSentence('Use the U.S. spelling in every reply.')).toBe(false);
  });
});

describe('the refusal words are distinct per refusal (W-44)', () => {
  it('an empty rule says what to do', () => {
    expect(new RuleEmptyError().message).toBe('Write the rule first.');
  });

  it("an over-length rule keeps the prototype's words", () => {
    expect(new RuleTooLongError().message).toBe(
      'That rule is too long. Keep it to one sentence of up to 200 characters.',
    );
  });
});
