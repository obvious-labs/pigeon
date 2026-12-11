import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The widget Manage dialog's keyboard and label contract (W-59 checker
 * findings, T7 tab): the Allowed-sites and Starter-prompts textareas carry
 * visible labels, so those labels must reach the controls programmatically
 * (axe's `label` rule flagged both when the Field's htmlFor pointed at an
 * id no control held), and Escape must close the dialog with focus
 * returned to its trigger (the STORYBOOK dialog contract; Q-3's keyboard
 * rules). These assertions hold the wiring to that contract so it cannot
 * silently regress.
 */

const buttons = readFileSync(path.join(import.meta.dirname, 'connector-buttons.tsx'), 'utf8');
const dialog = readFileSync(
  path.join(import.meta.dirname, '../../../../design/system/components/Dialog.tsx'),
  'utf8',
);

describe('the widget Manage dialog label contract', () => {
  it.each(['ob-widget-sites-input', 'ob-widget-prompts-input'])(
    'labels the %s textarea programmatically',
    (controlId) => {
      // The Field's id IS the htmlFor; the control inside must hold it.
      const fieldBlock = buttons.match(/<Field[\s\S]*?<\/Field>/g) ?? [];
      const owning = fieldBlock.find((block) => block.includes(controlId));
      expect(owning, `a Field wraps the ${controlId} textarea`).toBeTruthy();
      // The Field's own id prop (what htmlFor renders) must be the
      // control's id — not a bare variant no control holds.
      const fieldId = owning!.match(/<Field[^>]*id="([^"]+)"/)?.[1];
      expect(fieldId, 'the Field htmlFor targets the control').toBe(controlId);
      // The control itself carries the same id.
      const controlTag = owning!.includes('<textarea') ? 'textarea' : 'input';
      expect(owning).toMatch(new RegExp(`<${controlTag}[\\s\\S]*id="${controlId}"`));
    },
  );
});

describe('the Stripe key dialog label contract', () => {
  it('labels the key input programmatically', () => {
    // Same drift class the W-59 checker caught on the Manage dialog: the
    // Field's htmlFor pointed at an id no control held, so the visible
    // Stripe-key label reached nothing (axe's `label` rule).
    const fieldBlock = buttons.match(/<Field[\s\S]*?<\/Field>/g) ?? [];
    const owning = fieldBlock.find((block) => block.includes('ob-stripe-key-input'));
    expect(owning, 'a Field wraps the ob-stripe-key-input control').toBeTruthy();
    const fieldId = owning!.match(/<Field[^>]*id="([^"]+)"/)?.[1];
    expect(fieldId, 'the Field htmlFor targets the control').toBe('ob-stripe-key-input');
    expect(owning).toMatch(/<input[\s\S]*id="ob-stripe-key-input"/);
  });
});

describe('the widget Manage dialog Escape contract', () => {
  it('closes on Escape through the Dialog onClose wiring', () => {
    // The Manage dialog passes its close handler to Dialog, which listens
    // for Escape on the dialog element whenever a close handler is wired.
    const manage = buttons.match(/<Dialog[^>]*>/g) ?? [];
    const manageDialog = manage.find((block) => block.includes('CONNECTOR_NAMES[card.kind]'));
    expect(manageDialog, 'the Manage dialog renders a Dialog').toBeTruthy();
    expect(manageDialog).toContain('onClose={onClose}');
  });

  it('listens for Escape on every closable dialog, alerts included', () => {
    // Native dialogs fire a NON-BUBBLING `cancel` on Escape — React's
    // delegated onCancel prop never sees it, so the Dialog listens on the
    // dialog element itself, always prevents the default dismissal (React
    // owns the mount/unmount) and hands the gesture to its owner whenever
    // one is wired. An alert closes exactly as Cancel does (the Dec 9
    // owner decision — the library owns Escape for every closable dialog;
    // the 2026-12-10 re-walk's Disconnect Slack drift).
    expect(dialog).toContain("addEventListener('cancel'");
    expect(dialog).toContain('event.preventDefault()');
    expect(dialog).toMatch(/if \(onClose\) onClose\(\);/);
  });

  it('returns focus to the trigger on close', () => {
    expect(dialog).toContain('previouslyFocused.current');
    expect(dialog).toMatch(/opener\.focus\(\)/);
  });
});

describe('the GitHub connect dialog error contract (W-56)', () => {
  it('closes the connect dialog when the action refuses, so the alert is readable', () => {
    // The refusal draws on the connector card (ob-connector-error), which sits
    // under the open dialog's fixed scrim — the Continue handler must close
    // the dialog on error or a misconfigured deployment looks like silence.
    expect(buttons).toContain('connect(connectGithubAction, () => setOpen(null))');
  });

  it('runs the error-close in the refusal branch, before navigation', () => {
    const hook = buttons.match(/function useConnectAction[\s\S]*?\n}/)?.[0];
    expect(hook, 'useConnectAction is defined').toBeTruthy();
    // The refusal branch: set the error, then the caller's close, then return —
    // never reaching the reload/navigation branches.
    const refusal = hook!.match(/if \(!result\.ok\) \{[\s\S]*?\n      \}/)?.[0];
    expect(refusal, 'the refusal branch is present').toBeTruthy();
    expect(refusal).toContain('setError(result.error)');
    expect(refusal).toContain('onError?.()');
    expect(refusal).toContain('return;');
    expect(refusal).not.toContain('reload');
    expect(refusal).not.toContain('assign');
  });

  it('draws the refusal as a visible alert on the card', () => {
    expect(buttons).toMatch(/<p className="ob-connector-error" role="alert">/);
  });
});

describe('the disconnect dialog refusal contract (B2)', () => {
  const disconnect = buttons.match(/function DisconnectDialog[\s\S]*?\n}/)?.[0];

  it('keeps the dialog open and draws the gate refusal in place', () => {
    expect(disconnect, 'DisconnectDialog is defined').toBeTruthy();
    // The refusal branch: set the words and return — never the reload the
    // no-op used to perform, which made the refusal look like success.
    const refusal = disconnect!.match(/if \(!result\.ok\) \{[\s\S]*?\n      \}/)?.[0];
    expect(refusal, 'the refusal branch is present').toBeTruthy();
    expect(refusal).toContain('setRefusal(result.error)');
    expect(refusal).toContain('return;');
    expect(refusal).not.toContain('reload');
  });

  it('renders the refusal as a failure notice in the dialog body', () => {
    expect(disconnect).toContain('<Notice tone="failure">{refusal}</Notice>');
  });
});
