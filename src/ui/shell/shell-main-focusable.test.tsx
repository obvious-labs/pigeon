import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { AppShell } from './AppShell';

/**
 * The axe scrollable-region-focusable remedy (the re-walk's F-F, serious):
 * on long pages .shell-main is the scroll container, and a scrollable
 * region a keyboard user cannot reach is a serious violation (the Security
 * log's long list was the walked case). The main element takes the remedy:
 * tabindex 0 makes it focusable, and the accessible name tells a keyboard
 * user what landed in focus. The skip link targets #main, so the two
 * doors agree. A change that drops the focusability or the label must
 * rerun the axe rule, not relax this test.
 */

function shellMarkup(): string {
  return renderToStaticMarkup(
    <AppShell pathname="/inbox/all" onSignOut={async () => {}}>
      <p>page</p>
    </AppShell>,
  );
}

describe('the shell main is a focusable, named scroll region (axe, F-F)', () => {
  test('the main element is keyboard-focusable, not programmatically only', () => {
    expect(shellMarkup()).toContain('<main class="shell-main" id="main" tabindex="0"');
  });

  test('the main element carries an accessible name', () => {
    expect(shellMarkup()).toContain('aria-label="Main content"');
  });
});
