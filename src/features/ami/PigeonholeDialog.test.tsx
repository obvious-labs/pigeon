// The create-flow behavior tests run in happy-dom (per-file environment)
// because choosing a picker level and saving are DOM events; the static
// render assertions below keep working under the same environment.
// @vitest-environment happy-dom
/**
 * The edit dialog's reserved-hole contract (A-11, walked on the 2026-12-10
 * preview): a reserved hole — Shooed, Needs a human — used to render the
 * same Draft only / Ask first / Send segmented control as any other hole,
 * and its save then sent a real level the domain correctly refused, so
 * every edit of a reserved hole failed with the dialog still open. Now the
 * dialog shows the hole's chip word and no control to set, statically
 * pinned here (the suite renders with react-dom/server, no DOM):
 *
 * - A reserved hole's dialog shows its chip word (Never Ami / No reply)
 *   and never the segmented level options.
 * - A normal hole's dialog still offers the three levels.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { act } from 'react';

// React 19 only treats act() as a test environment when this flag is set;
// without it every act call warns (the render still works).
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  useRouterFinish: undefined,
}));

import { PigeonholeDialog } from './PigeonholeDialog';
import type { AutonomyLevel } from '@/core/ami/settings';
import type { ActionResult } from '@/core/shared/action-result';
import type { PigeonholeRowView } from './PigeonholeSettingsScreen';

const members = [{ id: 'm1', name: 'Wren Castellanos' }];

function holeWith(autonomyValue: string): PigeonholeRowView {
  return {
    id: 'hole-1',
    name: 'Needs a human',
    description: 'Contracts, legal questions, or anyone upset twice.',
    marker: 'bug',
    goesTo: 'Unassigned',
    autonomy: 'Never Ami',
    goesToValue: null,
    autonomyValue,
  };
}

const noop = () => {};
const noopAction = async () => ({ ok: true as const, data: null });

describe('the dialog action row (dialog directive, Dec 10 2026)', () => {
  // The dialog directive (DESIGN-SYSTEM.md, "Dialog forms and action rows";
  // BUILD-NOTES.md's handback from PR #184/#228): cancel/secondary left of
  // the primary, which sits rightmost. Pinned statically like
  // rename-workspace-dialog.test.tsx — DOM order is tab order.
  it('keeps Cancel left of Add pigeonhole on a new hole', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={null}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    const cancel = markup.indexOf('>Cancel<');
    const add = markup.indexOf('>Add pigeonhole<');
    expect(cancel).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(cancel);
  });

  it('keeps Cancel left of Save pigeonhole on an edit', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('draft_only')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    const cancel = markup.indexOf('>Cancel<');
    const save = markup.indexOf('>Save pigeonhole<');
    expect(cancel).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(cancel);
  });

  it("carries the Description sorting note in the field's helper line", () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={null}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Ami sorts by this description');
    expect(markup).toContain('pg-field-hint');
    expect(markup).not.toContain('pigeonhole-settings-description-meta');
  });
});

describe('the edit dialog on a reserved hole (A-11)', () => {
  it('a reserved hole shows its chip word and no segmented control', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('never')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Never Ami');
    expect(markup).toContain('no autonomy level to set');
    expect(markup).not.toContain('Draft only');
    expect(markup).not.toContain('Ask first');
  });

  it("Shooed's No reply chip word renders the same way", () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('no_reply')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('No reply');
    expect(markup).not.toContain('Send');
  });

  it('a normal hole still offers the three levels', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('draft_only')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Draft only');
    expect(markup).toContain('Ask first');
    expect(markup).toContain('Send');
  });
});

describe('the create flow honors the Autonomy picker (W-47, Dec 10 decision)', () => {
  // The Dec 10 bug: the New dialog rendered the picker but its save never
  // sent the chosen level, so every new hole landed at Draft only. Pinned
  // here at the dialog's edge: the create save passes exactly the level
  // the picker shows, and the untouched picker means Draft only.
  function renderDialog(
    addPigeonhole: (input: {
      name: string;
      description: string;
      goesTo: string | null;
      autonomy: AutonomyLevel;
    }) => Promise<ActionResult<null>>,
  ) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <PigeonholeDialog
          hole={null}
          members={members}
          goesToOptions={[{ value: 'm1', label: 'Wren Castellanos' }]}
          addPigeonhole={addPigeonhole}
          editPigeonhole={noopAction}
          onClose={noop}
          onSaved={noop}
        />,
      );
    });
    return {
      clickLevel(label: string) {
        const button = [...container.querySelectorAll('button')].find(
          (candidate) => candidate.textContent === label,
        );
        if (!button) throw new Error(`no picker button labeled ${label}`);
        act(() => {
          button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
      },
      save() {
        const button = [...container.querySelectorAll('button')].find(
          (candidate) => candidate.textContent === 'Add pigeonhole',
        );
        if (!button) throw new Error('no Add pigeonhole button');
        act(() => {
          button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
      },
      unmount() {
        act(() => root.unmount());
        container.remove();
      },
    };
  }

  it('creating with Ask first selected saves the hole at Ask first', async () => {
    const sent: Array<{ autonomy: AutonomyLevel }> = [];
    const dialog = renderDialog(async (input) => {
      sent.push({ autonomy: input.autonomy });
      return { ok: true as const, data: null };
    });
    dialog.clickLevel('Ask first');
    dialog.save();
    await act(async () => {});
    dialog.unmount();
    expect(sent).toEqual([{ autonomy: 'ask_first' }]);
  });

  it('creating with the picker untouched saves the hole at Draft only', async () => {
    const sent: Array<{ autonomy: AutonomyLevel }> = [];
    const dialog = renderDialog(async (input) => {
      sent.push({ autonomy: input.autonomy });
      return { ok: true as const, data: null };
    });
    dialog.save();
    await act(async () => {});
    dialog.unmount();
    expect(sent).toEqual([{ autonomy: 'draft_only' }]);
  });
});
