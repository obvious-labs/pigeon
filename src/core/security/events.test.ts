import { describe, expect, it } from 'vitest';

import {
  amiReadingChangedDetail,
  connectorEventDetail,
  customerErasedDetail,
  invitationAcceptedDetail,
  invitationRevokedDetail,
  invitationSentDetail,
  isSecurityEventAction,
  memberRemovedDetail,
  requiredMethodChangedDetail,
  roleChangedDetail,
  SECURITY_EVENT_ACTIONS,
  securityEventChipWords,
  signInDetail,
  signOutDetail,
  twoStepOffDetail,
  twoStepOnDetail,
} from './events';

/**
 * The security log's words (issue #331): the closed set, the chip words
 * per class, and the one-line details the writers store. Pure, so the
 * copy is pinned without a render (Q-5).
 */
describe('security event words', () => {
  it('records a closed set covering every event class the log owns', () => {
    expect(SECURITY_EVENT_ACTIONS).toEqual([
      'sign_in',
      'sign_out',
      'two_step_on',
      'two_step_off',
      'invitation_sent',
      'invitation_accepted',
      'invitation_revoked',
      'member_removed',
      'role_changed',
      'required_method_changed',
      'connector_connected',
      'connector_disconnected',
      'connector_revoked',
      'ami_reading_changed',
      'customer_erased',
      'workspace_exported',
      'workspace_deleted',
      'account_deleted',
      'retention_changed',
      'retention_swept',
    ]);
  });

  it('refuses an action outside the set', () => {
    expect(isSecurityEventAction('sign_in')).toBe(true);
    expect(isSecurityEventAction('sorted')).toBe(false);
    expect(isSecurityEventAction('')).toBe(false);
  });

  it('pins the sign-in and sign-out lines', () => {
    expect(signInDetail()).toBe('Signed in.');
    expect(signOutDetail()).toBe('Signed out.');
  });

  it('pins the two-step lines', () => {
    expect(twoStepOnDetail()).toBe('Two-step verification turned on.');
    expect(twoStepOffDetail()).toBe('Two-step verification turned off.');
  });

  it('pins the invitation lines, with the granted role in the acceptance', () => {
    expect(invitationSentDetail('wren@birdseed.example')).toBe(
      'Invitation sent to wren@birdseed.example.',
    );
    expect(invitationAcceptedDetail('wren@birdseed.example', 'member')).toBe(
      'wren@birdseed.example accepted the invitation and joined as a member.',
    );
    expect(invitationAcceptedDetail('wren@birdseed.example', 'owner')).toBe(
      'wren@birdseed.example accepted the invitation and joined as an owner.',
    );
    expect(invitationRevokedDetail('wren@birdseed.example')).toBe(
      'Invitation to wren@birdseed.example revoked.',
    );
  });

  it('pins the member and role lines, with an honest fallback when no name', () => {
    expect(memberRemovedDetail('Wren')).toBe('Wren removed from the workspace.');
    expect(memberRemovedDetail(null)).toBe('A member removed from the workspace.');
    expect(roleChangedDetail('Wren', 'member', 'owner')).toBe(
      "Wren's role changed from member to owner.",
    );
    expect(roleChangedDetail(null, 'owner', 'member')).toBe(
      "A member's role changed from owner to member.",
    );
  });

  it('pins the required-method lines', () => {
    expect(requiredMethodChangedDetail('google')).toBe(
      'Sign-in now requires Google. Email sign-in links are refused.',
    );
    expect(requiredMethodChangedDetail(null)).toBe(
      'The required sign-in method was cleared. Any sign-in method works again.',
    );
  });

  it('names each connector by its label for all three connector events', () => {
    expect(connectorEventDetail('gmail', 'connected')).toBe('Gmail connected.');
    expect(connectorEventDetail('chat_widget', 'disconnected')).toBe(
      'Chat widget disconnected. Its credentials were removed.',
    );
    expect(connectorEventDetail('notion', 'revoked')).toBe(
      "Notion's access was revoked. Nothing is read until it connects again.",
    );
  });

  it('pins the reading lines for both modes', () => {
    expect(amiReadingChangedDetail('redact')).toBe(
      'What Ami reads was set to redacted messages: sensitive details are replaced before anything is sent to the model.',
    );
    expect(amiReadingChangedDetail('full')).toBe(
      'What Ami reads was set to messages as written, with no redaction before they are sent to the model.',
    );
  });

  it('pins the erasure line to what the erasure actually removes (the #332 walk)', () => {
    // The customer's row in this workspace is deleted with the
    // conversations, so the line must not read as if only the
    // conversations left. It also stays inside what the erase dialog
    // promises: their account with the product is not claimed.
    expect(customerErasedDetail('Nell Abara', 1)).toBe(
      'Nell Abara was erased, along with 1 conversation, every draft and the record of who did what.',
    );
    expect(customerErasedDetail('Nell Abara', 3)).toBe(
      'Nell Abara was erased, along with 3 conversations, every draft and the record of who did what.',
    );
  });

  it('draws chip words for every action in the set', () => {
    for (const action of SECURITY_EVENT_ACTIONS) {
      expect(securityEventChipWords(action).length).toBeGreaterThan(0);
    }
    expect(securityEventChipWords('sign_in')).toBe('Sign-in');
    expect(securityEventChipWords('invitation_revoked')).toBe('Invitation');
    expect(securityEventChipWords('connector_revoked')).toBe('Connector');
    expect(securityEventChipWords('ami_reading_changed')).toBe('Ami');
  });
});
