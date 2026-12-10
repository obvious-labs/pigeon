/**
 * Static pins for the build-owner dialog directive (Dec 10 2026,
 * todo_B9zKPdtC): full-width dialog fields with an explicit narrow
 * exception, the named stacked-form gaps, and the primary-rightmost action
 * row. The rules are caller conventions, not enforced markup, so the pins
 * read the pattern sources themselves — the same files the Storybook story
 * renders.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('the dialog form directive (Dec 10 2026)', () => {
  it('names the stacked-form gaps as tokens pointing at the base scale', () => {
    const tokens = read('design/system/tokens.css');
    expect(tokens).toContain('--form-gap-label-control: var(--space-2)');
    expect(tokens).toContain('--form-gap-control-hint: var(--space-1h)');
    expect(tokens).toContain('--form-gap-group: var(--space-6)');
  });

  it('spans dialog fields full width and keeps the narrow exception', () => {
    const dialog = read('design/system/components/dialog.css');
    expect(dialog).toMatch(
      /\.pg-dialog \.pg-field:not\(\.pg-field--narrow\)\s*{\s*max-width:\s*none;/,
    );
    const field = read('design/system/components/field.css');
    expect(field).toMatch(/\.pg-field--narrow\s*{\s*max-width:\s*360px;/);
    expect(field).toContain('margin-bottom: var(--form-gap-label-control)');
    expect(field).toContain('margin-top: var(--form-gap-control-hint)');
  });

  it('right-aligns the action rows, primary rightmost even when the row wraps', () => {
    const dialog = read('design/system/components/dialog.css');
    const draft = read('design/system/patterns/inbox/ami-draft/ami-draft.css');
    for (const rule of [dialog, draft]) {
      expect(rule).toContain('justify-content: flex-end;');
    }
  });

  it('writes the rules and the prototype-override note in DESIGN-SYSTEM.md', () => {
    const doc = read('design/system/DESIGN-SYSTEM.md');
    expect(doc).toContain('## Dialog forms and action rows');
    expect(doc).toContain('outrank the prototypes');
    expect(doc).toContain('woc_fidelity1');
  });

  it('orders the dialog stories primary-rightmost, cancel to its left', () => {
    const stories = read('design/system/stories/components/dialog.stories.jsx');
    // Confirm story: the quiet Keep Flock precedes the primary Cancel Flock.
    const keep = stories.indexOf('<Button tone="quiet">Keep Flock</Button>');
    const cancelFlock = stories.indexOf('<Button>Cancel Flock</Button>');
    expect(keep).toBeGreaterThan(-1);
    expect(cancelFlock).toBeGreaterThan(keep);
    // Form story: Cancel precedes Add pigeonhole.
    const cancel = stories.indexOf('<Button tone="quiet">Cancel</Button>');
    const add = stories.indexOf('<Button>Add pigeonhole</Button>');
    expect(cancel).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(cancel);
  });
});
