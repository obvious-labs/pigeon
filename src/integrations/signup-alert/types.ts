/**
 * The sign-up alert (OD-3): a one-way notification to the team Slack channel
 * when a new workspace signs up. This is an internal alert over a plain
 * incoming webhook — separate from the customer-facing Slack connector
 * (../slack), which has its own credentials and never sees this webhook.
 */

export interface WorkspaceSignup {
  workspaceName: string;
  actorEmail?: string;
  /** When the workspace was created (ISO 8601). */
  signedUpAt: string;
}

export interface SignupAlertSender {
  /**
   * Posts the sign-up notification to the team channel. The sender built by
   * createSignupAlertSender never rejects — a Slack failure is logged and
   * swallowed (the OD-3 fail-safe) — so awaiting it can never fail sign-up.
   */
  notifyWorkspaceSignup(signup: WorkspaceSignup): Promise<void>;
}
