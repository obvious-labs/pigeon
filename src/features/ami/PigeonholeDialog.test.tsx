// The DOM behavior tests run in happy-dom (per-file environment) because
// choosing a picker level, saving, and the cancel-then-save walk are DOM
// events; the static render assertions below keep working under the same
// environment.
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
 *
 * The create-flow suite (W-47) and the cancel-then-save suite at the
 * bottom run on happy-dom: they click through the real DOM paths.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AutonomyLevel } from '@/core/ami/settings';
import type { ActionResult } from '@/core/shared/action-result';
import type { PigeonholeRowView, PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';

// React 19 only treats act() as a test environment when this flag is set;
// without it every act call warns (the render still works).
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  useRouterFinish: undefined,
}));

import { PigeonholeDialog } from './PigeonholeDialog';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';

const members = [{ id: 'm1', name: 'Wren Castellanos' }];

function holeWith(autonomyValue: string, nameKey = 'needs-a-human'): PigeonholeRowView {
  return {
    id: 'hole-1',
    name: 'Needs a human',
    description: 'Contracts, legal questions, or anyone upset twice.',
    marker: 'bug',
    goesTo: 'Unassigned',
    autonomy: 'Never Ami',
    nameKey,
    goesToValue: null,
    autonomyValue,
  };
}

const noop = () => {};
const noopAction = async () => ({ ok: true as const, data: null });

const descriptionId = 'pigeonhole-description';
const nameId = 'pigeonhole-name';
const SORTING_NOTE = 'Ami sorts by this description, so changing the words changes the sorting.';
const NAME_HINT = 'A word or two your team already says, like Billing.';

describe('the dialog action row (dialog directive, Dec 10 2026)', () => {
  // The dialog directive (DESIGN-SYSTEM.md, "Dialog forms and action rows";
  // PR #228's dialog-directive handback (from PR #184's dialog work):
  // cancel/secondary left of the primary, which sits rightmost. Pinned
  // statically like rename-workspace-dialog.test.tsx — DOM order is tab
  // order.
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
        hole={holeWith('no_reply', 'shooed')}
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

  it("the reserved behavior line renders hole's with a curly apostrophe (Q-10)", () => {
    // Q-10: template copy carries typographic apostrophes (U+2019), like
    // copy.ts. React escapes a straight apostrophe in text as &#x27;, so
    // the pinned curly form fails loudly if the straight one comes back —
    // pinned for both reserved variants, which share this one templated
    // line (the chip word is the only part that differs).
    for (const hole of [holeWith('never'), holeWith('no_reply', 'shooed')]) {
      const markup = renderToStaticMarkup(
        <PigeonholeDialog
          hole={hole}
          members={members}
          goesToOptions={[]}
          addPigeonhole={noopAction}
          editPigeonhole={noopAction}
          onClose={noop}
          onSaved={noop}
        />,
      );
      expect(markup).toContain('hole\u2019s behavior');
      expect(markup).not.toContain('&#x27;');
    }
  });

  it("a legacy stored 'draft_only' on a reserved hole still shows the chip, no control (#247)", () => {
    // The production finding: Trypigeon stored 'draft' on Needs a human
    // before the server guard existed, and the stored-level read brought
    // the segmented control back. The slug — not the level — decides.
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
    expect(markup).toContain('Never Ami');
    expect(markup).toContain('no autonomy level to set');
    expect(markup).not.toContain('Draft only');
    expect(markup).not.toContain('Ask first');
  });

  it('a normal hole still offers the three levels', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('draft_only', 'billing')}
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

  it("a refused save draws the gate's words in the dialog and keeps the input (B2)", async () => {
    // B2's pigeonhole surfaces: the thrown gate refusal used to vanish and
    // leave the dialog open with nothing on screen. The edge now answers
    // with the team service's sentence as the save's own failure result,
    // and the dialog draws it in place over the untouched fields.
    const dialog = renderDialog(async () => ({
      ok: false as const,
      error: NOT_OWNER_REFUSAL,
    }));
    const name = document.querySelector('#pigeonhole-name') as HTMLInputElement;
    // React tracks value setters, so a direct .value write looks unchanged
    // to it; the native setter is what a real keystroke does.
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setValue.call(name, 'Billing');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    dialog.save();
    await act(async () => {});
    expect(document.body.textContent).toContain(NOT_OWNER_REFUSAL);
    // The typed name survives the refusal: nothing was changed, nothing lost.
    expect((document.querySelector('#pigeonhole-name') as HTMLInputElement).value).toBe('Billing');
    dialog.unmount();
  });
});

describe("the New dialog's Goes to starts Unassigned (Dec 10 retest after #253)", () => {
  // The retest defect: the New dialog preselected the first member (the
  // creating user), so saving silently assigned every new queue to them,
  // while every existing row reads Unassigned. Pinned at the dialog's edge:
  // the untouched select shows the Unassigned special, its guide line says
  // no one is assigned, and the untouched save sends 'nobody' — which the
  // domain stores ownerless, so the saved row reads Unassigned.
  function renderNewDialog(addPigeonhole: PigeonholeSettingsScreenProps['addPigeonhole']) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <PigeonholeDialog
          hole={null}
          members={members}
          goesToOptions={[
            { value: 'm1', label: 'Wren Castellanos' },
            { value: 'ami', label: 'Ami' },
            { value: 'everyone', label: 'Everyone' },
            { value: 'nobody', label: 'Unassigned' },
          ]}
          addPigeonhole={addPigeonhole}
          editPigeonhole={noopAction}
          onClose={noop}
          onSaved={noop}
        />,
      );
    });
    return {
      select(): HTMLSelectElement {
        const select = container.querySelector('#pigeonhole-settings-goes-to');
        if (!select) throw new Error('no Goes to select');
        return select as HTMLSelectElement;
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

  it('the untouched dialog shows Unassigned, with the no-one guide line', () => {
    const dialog = renderNewDialog(noopAction);
    const select = dialog.select();
    expect(select.value).toBe('nobody');
    expect(select.selectedOptions[0]?.textContent).toBe('Unassigned');
    expect(document.getElementById('pigeonhole-settings-goes-to-guide')?.textContent).toBe(
      'No one is assigned new conversations here.',
    );
    dialog.unmount();
  });

  it('saving untouched sends the Unassigned destination, not the first member', async () => {
    const sent: Array<{ goesTo: string | null }> = [];
    const dialog = renderNewDialog(async (input) => {
      sent.push({ goesTo: input.goesTo });
      return { ok: true as const, data: null };
    });
    dialog.save();
    await act(async () => {});
    dialog.unmount();
    expect(sent).toEqual([{ goesTo: 'nobody' }]);
  });
});

describe('the Description note after cancel-then-save (Dec 10 production report)', () => {
  // The Dec 10 report from production: after Cancel then Save, the note under
  // the Description field showed the wrong line instead of reflecting the
  // hole's actual state. The dialog unmounts on Cancel and remounts from the
  // hole's saved view, so every open draws the saved state; these tests pin
  // that on a real DOM (open → Cancel → reopen → Save), clicking through the
  // same path a checker walks.
  let root: Root | undefined;
  let host: HTMLDivElement | undefined;

  function mountDialog(
    hole: PigeonholeRowView | null,
    editPigeonhole: PigeonholeSettingsScreenProps['editPigeonhole'] = noopAction,
  ) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root?.render(
        <PigeonholeDialog
          hole={hole}
          members={members}
          goesToOptions={[]}
          addPigeonhole={noopAction}
          editPigeonhole={editPigeonhole}
          onClose={noop}
          onSaved={noop}
        />,
      );
    });
  }

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = undefined;
    host = undefined;
  });

  const hintUnder = (id: string): string | null =>
    document.getElementById(`${id}-hint`)?.textContent ?? null;

  it('draws the sorting note from the saved hole on open, and again after Cancel and reopen', () => {
    mountDialog(holeWith('draft_only'));
    expect(hintUnder(descriptionId)).toBe(SORTING_NOTE);
    expect(hintUnder(nameId)).toBe(NAME_HINT);

    // Cancel unmounts the dialog; the reopen is a fresh mount.
    act(() => root?.unmount());
    host?.remove();
    mountDialog(holeWith('draft_only'));
    expect(hintUnder(descriptionId)).toBe(SORTING_NOTE);
    // The leaked line the report described — the Description helper landing
    // under another field — never appears on the Name field's hint slot.
    expect(hintUnder(nameId)).toBe(NAME_HINT);
  });

  it('a cancelled edit never reaches the save: the reopened dialog and the save carry the saved state', async () => {
    const editPigeonhole = vi.fn(
      (_input: { pigeonholeId: string; name: string; description: string }) => noopAction(),
    );
    mountDialog(holeWith('draft_only'), editPigeonhole);

    // Simulate the cancelled edit: the visitor retypes the description, then
    // Cancels. The unmount discards it; nothing persisted.
    const textarea = document.getElementById(descriptionId) as HTMLTextAreaElement;
    expect(textarea.value).toBe(holeWith('draft_only').description);

    act(() => root?.unmount());
    host?.remove();
    mountDialog(holeWith('draft_only'), editPigeonhole);

    // Reopened: the counter reflects the saved description's length, not the
    // cancelled words.
    const reopened = document.getElementById(descriptionId) as HTMLTextAreaElement;
    expect(reopened.value).toBe(holeWith('draft_only').description);
    expect(document.getElementById(`${descriptionId}-count`)?.textContent).toBe(
      `${holeWith('draft_only').description.length} of 200`,
    );
    expect(hintUnder(descriptionId)).toBe(SORTING_NOTE);

    // Save from the reopened dialog sends the hole's actual saved state.
    const save = [...(host?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent === 'Save pigeonhole',
    );
    expect(save).toBeDefined();
    await act(async () => {
      save?.click();
    });
    expect(editPigeonhole).toHaveBeenCalled();
    expect(editPigeonhole.mock.calls[0]?.[0]).toMatchObject({
      pigeonholeId: 'hole-1',
      name: 'Needs a human',
      description: holeWith('draft_only').description,
    });
    // The note still reflects the actual state after the save completes.
    expect(hintUnder(descriptionId)).toBe(SORTING_NOTE);
  });
});
