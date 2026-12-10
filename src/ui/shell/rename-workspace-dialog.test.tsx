/**
 * The build-owner dialog directive (Dec 10 2026, todo_B9zKPdtC): in every
 * dialog and action row the primary action sits rightmost, cancel/secondary
 * to its left. Pinned statically (react-dom/server, no DOM) on the rename
 * dialog: the row's DOM order is its tab order, and the directive keeps it
 * Cancel first exactly as the pre-directive rows tabbed.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

import { RenameWorkspaceDialog } from './RenameWorkspaceDialog';
import type { ActionResult } from '@/core/shared/action-result';

const rename = async (): Promise<ActionResult<null>> => ({ ok: true, data: null });

describe('the rename dialog action row (dialog directive, Dec 10 2026)', () => {
  it('keeps Cancel left of the primary Save name in DOM order', () => {
    const html = renderToStaticMarkup(
      <RenameWorkspaceDialog currentName="Bird Seed" rename={rename} onClose={() => {}} />,
    );
    const cancel = html.indexOf('>Cancel<');
    const save = html.indexOf('>Save name<');
    expect(cancel).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(cancel);
  });

  it('renders the plain pg-field — no narrow opt-out, so the dialog CSS spans it full width', () => {
    const html = renderToStaticMarkup(
      <RenameWorkspaceDialog currentName="Bird Seed" rename={rename} onClose={() => {}} />,
    );
    expect(html).toContain('pg-field');
    expect(html).not.toContain('pg-field--narrow');
  });
});
