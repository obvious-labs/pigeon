// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { StartScreen } from './StartScreen';
import { DELETE_ACCOUNT_EMAIL_MISMATCH } from '@/core/account/deletion';

/**
 * The create-or-join screen's account controls (the F-G finding): a
 * workspaceless person's whole product surface is this screen, so the
 * account controls must be on it, discoverable beside the primaries.
 * The reachability is pinned here in words, the deletion act in the
 * action's db test.
 */

const createAction = async () => ({ ok: true as const, data: { url: '/onboarding' } });

function screen() {
  return renderToStaticMarkup(
    <StartScreen
      email="shells@birdseed.example"
      create={createAction}
      signOut={async () => {}}
      deleteAccount={{ run: async () => ({ ok: true as const, data: null }) }}
    />,
  );
}

describe('the create-or-join screen (S-3, with the F-G account controls)', () => {
  it('keeps the create-or-join actions primary', () => {
    const html = screen();
    expect(html).toContain('Create workspace');
    expect(html).toContain('Joining a team instead?');
  });

  it('carries the account controls with the account menu words', () => {
    const html = screen();
    expect(html).toContain('Your account');
    expect(html).toContain('Signed in as shells@birdseed.example');
    expect(html).toContain('Sign out');
    expect(html).toContain('Delete your account');
  });

  it('opens the shared deletion dialog with the workspaceless words', async () => {
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react-dom/test-utils');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    let runInput: string | undefined;
    try {
      await act(async () => {
        root.render(
          <StartScreen
            email="shells@birdseed.example"
            create={createAction}
            signOut={async () => {}}
            deleteAccount={{
              run: async (input) => {
                runInput = input.typedEmail;
                return { ok: false, error: DELETE_ACCOUNT_EMAIL_MISMATCH };
              },
            }}
          />,
        );
      });
      const open = [...host.querySelectorAll('button')].find(
        (button) => button.textContent === 'Delete your account',
      );
      expect(open).toBeDefined();
      await act(async () => {
        open!.click();
      });
      const dialog = host.querySelector('dialog');
      expect(dialog).toBeTruthy();
      expect(dialog!.getAttribute('role')).toBe('alertdialog');
      expect(dialog!.textContent).toContain('Delete your account?');
      // The words come from the deletion core, so the screen and the
      // server's gate draw the same sentences.
      expect(dialog!.textContent).toContain('You hold no workspace');
      expect(dialog!.textContent).toContain('Type "shells@birdseed.example" to confirm');
      // The typed confirmation arms the button; the act receives the
      // typed email and the refusal surfaces (the return is a refusal so
      // the test never navigates).
      const input = host.querySelector<HTMLInputElement>('#delete-account-confirm')!;
      const setValue = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )!.set!;
      await act(async () => {
        setValue.call(input, 'shells@birdseed.example');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const confirm = [...host.querySelectorAll('button')].find(
        (button) => button.textContent === 'Delete my account' && !button.disabled,
      );
      expect(confirm).toBeDefined();
      await act(async () => {
        confirm!.click();
      });
      expect(runInput).toBe('shells@birdseed.example');
      expect(host.querySelector('[role="alert"]')?.textContent).toBe(DELETE_ACCOUNT_EMAIL_MISMATCH);
    } finally {
      await act(async () => {
        root.unmount();
      });
      host.remove();
    }
  });
});
