/**
 * The security event log's vocabulary and words (issue #331). The action
 * set is closed: an event the code cannot name cannot be written, and the
 * screen's chips answer to the same set. Every detail builder is a pure
 * function so the tests pin the copy (Q-5) and the writers stay thin.
 * All words are American English sentences, one line each.
 */
import { CONNECTOR_NAMES } from '@/core/connectors/copy';
import type { ConnectorKind } from '@/core/shared/enums';

/** The closed set of security events the log records. */
export const SECURITY_EVENT_ACTIONS = [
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
] as const;

export type SecurityEventAction = (typeof SECURITY_EVENT_ACTIONS)[number];

/** Whether a stored action is one the vocabulary names. */
export function isSecurityEventAction(value: string): value is SecurityEventAction {
  return (SECURITY_EVENT_ACTIONS as readonly string[]).includes(value);
}

/** The chip words one event class draws on the log screen. */
export function securityEventChipWords(action: SecurityEventAction): string {
  switch (action) {
    case 'sign_in':
      return 'Sign-in';
    case 'sign_out':
      return 'Sign-out';
    case 'two_step_on':
    case 'two_step_off':
      return 'Two-step';
    case 'invitation_sent':
    case 'invitation_accepted':
    case 'invitation_revoked':
      return 'Invitation';
    case 'member_removed':
      return 'Member';
    case 'role_changed':
      return 'Role';
    case 'required_method_changed':
      return 'Sign-in method';
    case 'connector_connected':
    case 'connector_disconnected':
    case 'connector_revoked':
      return 'Connector';
    case 'ami_reading_changed':
      return 'Ami';
    case 'customer_erased':
      return 'Erasure';
    case 'workspace_exported':
      return 'Export';
    case 'workspace_deleted':
      return 'Workspace';
    case 'account_deleted':
      return 'Account';
    case 'retention_changed':
    case 'retention_swept':
      return 'Retention';
  }
}

/** Signed in. */
export function signInDetail(): string {
  return 'Signed in.';
}

/** Signed out. */
export function signOutDetail(): string {
  return 'Signed out.';
}

/** Two-step verification turned on. */
export function twoStepOnDetail(): string {
  return 'Two-step verification turned on.';
}

/** Two-step verification turned off. */
export function twoStepOffDetail(): string {
  return 'Two-step verification turned off.';
}

/** Invitation sent. */
export function invitationSentDetail(email: string): string {
  return `Invitation sent to ${email}.`;
}

/** Invitation accepted: the invited role is what acceptance granted. */
export function invitationAcceptedDetail(email: string, role: string): string {
  return `${email} accepted the invitation and joined as ${
    role === 'owner' ? 'an owner' : 'a member'
  }.`;
}

/** Invitation revoked. */
export function invitationRevokedDetail(email: string): string {
  return `Invitation to ${email} revoked.`;
}

/** Member removed. A name the roster cannot supply falls back honestly. */
export function memberRemovedDetail(name: string | null): string {
  return `${name ?? 'A member'} removed from the workspace.`;
}

/** Role changed. */
export function roleChangedDetail(name: string | null, from: string, to: string): string {
  return `${name ?? 'A member'}'s role changed from ${from} to ${to}.`;
}

/** The workspace's required sign-in method changed. */
export function requiredMethodChangedDetail(method: 'google' | null): string {
  return method === 'google'
    ? 'Sign-in now requires Google. Email sign-in links are refused.'
    : 'The required sign-in method was cleared. Any sign-in method works again.';
}

/** A connector's connected / disconnected / revoked line. */
export function connectorEventDetail(
  kind: ConnectorKind,
  event: 'connected' | 'disconnected' | 'revoked',
): string {
  const name = CONNECTOR_NAMES[kind];
  if (event === 'connected') return `${name} connected.`;
  if (event === 'disconnected') return `${name} disconnected. Its credentials were removed.`;
  return `${name}'s access was revoked. Nothing is read until it connects again.`;
}

/** The what-Ami-reads choice changed (issue #333's setting, now audited). */
export function amiReadingChangedDetail(reading: 'redact' | 'full'): string {
  return reading === 'redact'
    ? 'What Ami reads was set to redacted messages: sensitive details are replaced before anything is sent to the model.'
    : 'What Ami reads was set to messages as written, with no redaction before they are sent to the model.';
}

/**
 * A customer and every conversation they had with the workspace were
 * erased. The name is the visitor's own at erase time: the words pin what
 * left (the workspace's whole trail, the row included) without claiming
 * anything about their account with the product, which the erase dialog
 * already says is not touched.
 */
export function customerErasedDetail(name: string, conversations: number): string {
  return (
    `${name} was erased, along with ${conversations === 1 ? '1 conversation' : `${conversations} conversations`}` +
    `, every draft and the record of who did what.`
  );
}

/** Deleted their account. The address is the line's only name: the
 * actor's row is gone with the account, so the log cannot attribute
 * the event to a person any more.
 */
export function accountDeletedDetail(email: string): string {
  return `${email} deleted their account.`;
}

/** The workspace itself was deleted by its owner. The name is the line's
 * subject: the workspace's own log dies with the workspace, so this
 * record lives and dies inside the deletion's transaction.
 */
export function workspaceDeletedDetail(name: string): string {
  return `${name} was deleted.`;
}

/** The retention window changed (issue #332). Off is a choice too: the
 * line says so in the same words the setting's card uses.
 */
export function retentionChangedDetail(days: number | null): string {
  return days === null
    ? 'The retention window was turned off. Nothing is deleted on a clock.'
    : `The retention window was set: completed conversations older than ${days} days are deleted.`;
}

/** One retention sweep ran (issue #332). A sweep that deletes nothing
 * records nothing: the log says what left, not that a clock ticked.
 */
export function retentionSweptDetail(days: number, deleted: number): string {
  const subject = deleted === 1 ? '1 completed conversation' : `${deleted} completed conversations`;
  const verb = deleted === 1 ? 'was' : 'were';
  return `${subject} older than ${days} days ${verb} deleted by the retention sweep.`;
}
