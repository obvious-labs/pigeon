import { createFaultGate, type FaultSwitches } from './fault-gate';
import { signupMessage } from '@/integrations/signup-alert';
import type { SignupAlertSender, WorkspaceSignup } from '@/integrations/signup-alert/types';

/**
 * The scripted double for the sign-up alert sender: records every accepted
 * notification in an outbox and shares the fault-gate switches, so a checker
 * can arm a Slack failure and watch the sender absorb it (OD-3 fail-safe).
 */

export interface SentSignupAlert {
  signup: WorkspaceSignup;
  /** The message body the sender posted. */
  text: string;
  sentAt: string;
}

export interface SignupAlertDouble extends SignupAlertSender {
  readonly switches: FaultSwitches;
  /** Everything notifyWorkspaceSignup accepted, oldest first. */
  readonly outbox: readonly SentSignupAlert[];
}

export function createSignupAlertDouble(): SignupAlertDouble {
  const outbox: SentSignupAlert[] = [];
  const { gate, switches } = createFaultGate('the sign-up alert');

  return {
    switches,
    outbox,

    async notifyWorkspaceSignup(signup: WorkspaceSignup): Promise<void> {
      await gate();
      outbox.push({
        signup: { ...signup },
        text: signupMessage(signup),
        sentAt: new Date().toISOString(),
      });
    },
  };
}
