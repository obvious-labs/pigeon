import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The team invite form's label contract (W-59 follow-up, T8 tab): the Email
 * input carries a visible label, so the label must reach the control
 * programmatically (axe's `label` rule flagged it while the Field's htmlFor
 * pointed at an id no control held). Same assertion shape as
 * connector-buttons.test.ts, which guards the widget Manage and Stripe key
 * dialogs.
 */

const inviteForm = readFileSync(path.join(import.meta.dirname, 'invite-form.tsx'), 'utf8');

describe('the team invite form label contract', () => {
  it('labels the email input programmatically', () => {
    const fieldBlock = inviteForm.match(/<Field[\s\S]*?<\/Field>/g) ?? [];
    const owning = fieldBlock.find((block) => block.includes('invite-email-input'));
    expect(owning, 'a Field wraps the invite-email-input control').toBeTruthy();
    const fieldId = owning!.match(/<Field[^>]*id="([^"]+)"/)?.[1];
    expect(fieldId, 'the Field htmlFor targets the control').toBe('invite-email-input');
    expect(owning).toMatch(/<input[\s\S]*id="invite-email-input"/);
  });

  it('labels the role picker programmatically (A4)', () => {
    const fieldBlock = inviteForm.match(/<Field[\s\S]*?<\/Field>/g) ?? [];
    const owning = fieldBlock.find((block) => block.includes('invite-role-select'));
    expect(owning, 'a Field wraps the invite-role-select control').toBeTruthy();
    const fieldId = owning!.match(/<Field[^>]*id="([^"]+)"/)?.[1];
    expect(fieldId, 'the Field htmlFor targets the control').toBe('invite-role-select');
    expect(owning).toMatch(/<Select[\s\S]*id="invite-role-select"/);
    // The picker submits its value with the form (the action reads name="role").
    expect(owning).toMatch(/name="role"/);
    // Both roles of the one role set (decision 0030) are offered.
    expect(owning).toContain('Member');
    expect(owning).toContain('Owner');
  });
});
