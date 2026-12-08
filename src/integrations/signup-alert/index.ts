import type { SignupAlertSender, WorkspaceSignup } from './types';

export type { SignupAlertSender, WorkspaceSignup } from './types';

/**
 * The sign-up alert sender (OD-3): posts a short notification to the team
 * Slack channel over a plain incoming webhook when a new workspace signs up.
 *
 * This is an internal alert, not the customer-facing Slack connector
 * (../slack): it has its own credential (SLACK_SIGNUP_WEBHOOK_URL, read only
 * in src/env.ts) and no mode dispatch — there is nothing to emulate beyond
 * the scripted double in src/test-support/signup-alert-double.ts.
 *
 * Hook point: the T2a/T2b sign-in/setup flow (PR #17) has not merged, so no
 * workspace-creation path exists on main yet. When it lands, the route or
 * core function that creates the workspace calls
 * `createSignupAlertSender({ webhookUrl: getEnv().slackSignupWebhookUrl })`
 * once and awaits `notifyWorkspaceSignup` after the workspace is committed.
 * The call never rejects, so it cannot fail sign-up.
 */

export interface SignupAlertSenderOptions {
  /**
   * The Slack incoming-webhook URL. Undefined (the secret is unset) builds
   * an inert sender: the notification is a no-op and raises no error.
   */
  webhookUrl?: string;
  /**
   * The transport, injectable for tests. Defaults to a POST of the JSON
   * payload; resolves on any Slack 2xx, rejects on a network or HTTP failure.
   */
  post?: (url: string, body: string) => Promise<void>;
}

/** The notification body; kept in one place for the double and tests. */
export function signupMessage(signup: WorkspaceSignup): string {
  const actor = signup.actorEmail ? ` by ${signup.actorEmail}` : '';
  return `New workspace: ${signup.workspaceName} signed up${actor}`;
}

async function postJson(url: string, body: string): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
  if (!response.ok) {
    throw new Error(`Slack incoming webhook responded ${response.status}`);
  }
}

export function createSignupAlertSender(options: SignupAlertSenderOptions = {}): SignupAlertSender {
  const { webhookUrl, post = postJson } = options;

  if (webhookUrl === undefined || webhookUrl === '') {
    // Inert (OD-3): no secret, no alert, no error.
    return { async notifyWorkspaceSignup() {} };
  }

  return {
    // Fail-safe (OD-3): a Slack failure is logged and swallowed so the
    // sign-up flow can never block or fail on this notification.
    async notifyWorkspaceSignup(signup) {
      try {
        await post(webhookUrl, JSON.stringify({ text: signupMessage(signup) }));
      } catch (error) {
        console.error('[signup-alert] Slack notification failed; sign-up continues:', error);
      }
    },
  };
}
