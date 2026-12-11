'use server';

/**
 * The Connectors page's actions (W-52..W-59). Each one is the app edge:
 * check the session, resolve the workspace, call one domain function, shape
 * a serializable result. Provider work happens in src/core/connectors and
 * the integrations layer, never here.
 */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  RoleRefusedError,
  requireOwnerContext,
  requireWorkspaceContext,
  type WorkspaceContext,
} from '@/auth/workspace';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';
import { after } from 'next/server';
import { syncGmailWorkspace } from '@/core/gmail-sync/service';
import { runSendKick } from '@/core/jobs/kicks';
import { SYNC_NOW_ERROR } from '@/core/connectors/copy';
import {
  actionFail,
  actionFailLogged,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { SUPPORT_ADDRESS_ERROR } from '@/core/shared/text';
import {
  connectChatWidget,
  connectNotion,
  connectStripe,
  completeSlackConnect,
  disconnectConnector,
  markConnectorNeedsAttention,
  saveStarterPrompts,
  saveWidgetSites,
  startGithubConnect,
  startGithubExistingConnect,
  startNotionConnect,
  startSlackConnect,
} from '@/core/connectors/connect';
import { CONNECTOR_KINDS } from '@/core/shared/enums';
import { loadSupportAddress } from '@/core/connectors/page';
import { startGmailConsent } from '@/core/setup/service';
import { getEnv } from '@/env';

/** The address schema setup step 1 parses with — one rule, both edges. */
const SupportAddressInput = z.string().email();

/**
 * What a connector action carries in its data slot: a status line only. A
 * redirect never rides here — ActionResult owns `url` at the top level and
 * the client reads it there, so a URL passed through `actionOk`'s data
 * argument would silently strand it (the W-56 regression: PR #143 nested
 * the GitHub install URL in data, the client saw no `result.url` and the
 * dialog just reloaded). Navigation URLs go through `actionOk({}, { url })`.
 */
export interface ConnectPayload {
  /** The page's status line after the action lands. */
  notice?: string;
}

/**
 * The owner gate's edge (decision 0031): every connector mutation checks
 * the gate first — connecting, disconnecting, revoking and saving widget
 * settings are workspace settings, and the workspace's settings belong to
 * its owner. Sync now (syncGmailNowAction below) is deliberately NOT
 * owner-gated: a member may pull mail and kick sends on the workspace's
 * behalf (decision 0031, against the recommendation).
 *
 * A refusal comes back as the action's own failure result (B2): the
 * designed words, logged — a thrown RoleRefusedError crossed the action
 * boundary and crashed the member's page into the error boundary (the
 * Dec 10 member-walk finding; the invite form's edge drew the same
 * conclusion in f45eb83). Any other error — the seat lockout among
 * them — still throws: nothing here swallows it.
 */
async function writableContext(
  event: string,
): Promise<{ ok: true; context: WorkspaceContext } | { ok: false; refusal: ActionResult<never> }> {
  try {
    return { ok: true, context: await requireOwnerContext() };
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    return {
      ok: false,
      refusal: actionFailLogged(NOT_OWNER_REFUSAL, { event, reason: 'not_owner' }),
    };
  }
}

/**
 * W-52: Connect Gmail from the Connectors page. When the workspace already
 * holds a support address, the consent starts straight away. When it does
 * not (the dead end: setup was skipped, and the page had no field to
 * type one into), the client opens the Gmail dialog instead — the card
 * asks for the address in place, the same words setup step 1 uses. The
 * refusal here is the safety net for the address vanishing between the
 * page render and the click, and it is logged like every other
 * handled failure.
 */
export async function connectGmailAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_gmail');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId } = gate.context;
  const env = getEnv();
  const supportAddress = await loadSupportAddress(db, organizationId);
  if (!supportAddress) {
    return actionFailLogged(
      'Add your support address in setup (account menu, then Replay setup), then connect Gmail here.',
      { event: 'gmail_connect', reason: 'missing_support_address', organizationId },
    );
  }
  const consent = await startGmailConsent(db, {
    env,
    organizationId,
    supportAddress,
    // The callback must return to this page — with the
    // honest failure on a refusal — never into the setup wizard.
    origin: 'connectors',
  });
  if (!consent.ok) {
    return actionFailLogged(consent.error, {
      event: 'gmail_connect',
      reason: 'consent_start_refused',
      organizationId,
    });
  }
  return actionOk({}, { url: consent.url });
}

/**
 * W-52's in-place path: the Gmail dialog's submit. The card asks
 * for the support address with setup step 1's words — "Support address",
 * then "Connect Gmail" — and the consent starts with the typed address.
 * A malformed address is refused before any provider call and logged
 *; the sentence goes back to the field, never into a log.
 */
export async function connectGmailWithAddressAction(
  _state: unknown,
  formData: FormData,
): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_gmail');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId } = gate.context;
  const env = getEnv();
  const address = String(formData.get('address') ?? '');
  // Zod first: the same address schema setup step 1 parses with —
  // a malformed address is refused before anything opens, the sentence
  // goes back to the field, and the refusal is logged without the address.
  if (!SupportAddressInput.safeParse(address).success) {
    return actionFailLogged(SUPPORT_ADDRESS_ERROR, {
      event: 'gmail_connect',
      reason: 'invalid_address',
      organizationId,
    });
  }
  const consent = await startGmailConsent(db, {
    env,
    organizationId,
    supportAddress: address,
    // Same return-path rule as the direct action above —
    // this trip began on the Connectors page and comes back to it.
    origin: 'connectors',
  });
  if (!consent.ok) {
    return actionFailLogged(consent.error, {
      event: 'gmail_connect',
      reason: 'consent_start_refused',
      organizationId,
    });
  }
  return actionOk({}, { url: consent.url });
}

/** W-53: Connect Slack. Redirects to the Slack app when configured; the double connects in place. */
export async function connectSlackAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_slack');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const env = getEnv();
  const start = startSlackConnect(env, organizationId);
  if (start.mode === 'redirect') return actionOk({}, { url: start.url });
  if (start.mode === 'unconfigured') return actionFail(start.reason);
  const done = await completeSlackConnect(db, env, {
    organizationId,
    state: 'emulated',
    code: 'emulated',
    connectedById: userId,
    redirectUri: `${env.appUrl}/api/connectors/slack/callback`,
  });
  if (!done.ok) return actionFail(done.reason);
  revalidatePath('/connectors');
  return actionOk({ notice: done.notice ?? undefined });
}

/** W-54: Connect Stripe with a pasted key. The refusal comes back as the field's error. */
export async function connectStripeAction(
  _state: unknown,
  formData: FormData,
): Promise<ActionResult<null>> {
  const gate = await writableContext('connector_connect_stripe');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const key = String(formData.get('key') ?? '');
  // Zod first: a pasted key is a non-empty string before the
  // service's own verification runs.
  if (!z.string().min(1).max(200).safeParse(key).success) {
    // Q-5: the field asks for a restricted key (label "Restricted key", hint
    // "Use a key starting rk_test_"), so the refusal uses the dialog's own
    // words, in the house error pattern — what happened, nothing lost, the
    // one thing to do.
    return actionFail(
      'Nothing was pasted yet. Nothing is saved. Paste a restricted key starting rk_test_, then try again.',
    );
  }
  const result = await connectStripe(db, getEnv(), {
    organizationId,
    key,
    connectedById: userId,
  });
  if (!result.ok) return actionFail(result.reason);
  revalidatePath('/connectors');
  return actionOk(null);
}

/** W-55: Connect Notion. Redirects to Notion's OAuth page when the app's
 * credentials are set (decision 0019); the double connects in place on CI
 * and sandboxes, and a deployed environment without credentials refuses
 * with the decision 0017 words. */
export async function connectNotionAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_notion');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const env = getEnv();
  const start = startNotionConnect(env, organizationId);
  if (start.mode === 'redirect') return actionOk({}, { url: start.url });
  if (start.mode === 'unconfigured') return actionFail(start.reason);
  const result = await connectNotion(db, env, { organizationId, connectedById: userId });
  if (!result.ok) return actionFail(result.reason);
  revalidatePath('/connectors');
  return actionOk({});
}

/** W-56: Connect GitHub. Sends the workspace to the installed app's install
 * page with a signed, workspace-bound state for the callback to verify. */
export async function connectGithubAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_github');
  if (!gate.ok) return gate.refusal;
  const { organizationId } = gate.context;
  const start = startGithubConnect(getEnv(), organizationId);
  if (start.mode === 'unconfigured') return actionFail(start.reason);
  return actionOk({}, { url: start.url });
}

/**
 * Connect GitHub when the organization
 * already has the app installed — GitHub's install page never returns for
 * that org, so the Connect dialog also offers the plain user-authorization
 * trip, whose callback picks the installation from GET /user/installations.
 */
export async function connectGithubExistingAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_github');
  if (!gate.ok) return gate.refusal;
  const { organizationId } = gate.context;
  const start = startGithubExistingConnect(getEnv(), organizationId);
  if (start.mode === 'unconfigured') return actionFail(start.reason);
  return actionOk({}, { url: start.url });
}

/** W-57: Connect the chat widget, generating its snippet key. */
export async function connectChatWidgetAction(): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_connect_chat_widget');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await connectChatWidget(db, { organizationId, connectedById: userId });
  revalidatePath('/connectors');
  return actionOk({});
}

/** W-58: Disconnect. Every dialog passes the kind; unknown kinds are refused. */
export async function disconnectAction(formData: FormData): Promise<ActionResult<null>> {
  const gate = await writableContext('connector_disconnect');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const kind = String(formData.get('kind') ?? '');
  // Zod, not a bare predicate: the same closed set, parsed —
  // and the narrowed kind is what reaches the service.
  const parsedKind = z.enum(CONNECTOR_KINDS).safeParse(kind);
  if (!parsedKind.success) return actionFail('Unknown connector.');
  await disconnectConnector(db, { organizationId, kind: parsedKind.data, actorUserId: userId });
  revalidatePath('/connectors');
  return actionOk(null);
}

/** W-57: save the allowed sites. */
export async function saveWidgetSitesAction(
  _state: unknown,
  formData: FormData,
): Promise<ActionResult<{ notice?: string }>> {
  const gate = await writableContext('connector_widget_sites');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId } = gate.context;
  const text = String(formData.get('sites') ?? '');
  if (!z.string().max(10_000).safeParse(text).success) {
    return actionFail('That site list is too long.');
  }
  const result = await saveWidgetSites(db, { organizationId, text });
  revalidatePath('/connectors');
  if (!result.ok) return actionFail(result.message);
  return actionOk({ notice: result.notice });
}

/** W-57: save the starter prompts. */
export async function saveStarterPromptsAction(
  _state: unknown,
  formData: FormData,
): Promise<ActionResult<{ notice?: string }>> {
  const gate = await writableContext('connector_starter_prompts');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId } = gate.context;
  const text = String(formData.get('prompts') ?? '');
  if (!z.string().max(10_000).safeParse(text).success) {
    return actionFail('That prompt list is too long.');
  }
  const result = await saveStarterPrompts(db, { organizationId, text });
  revalidatePath('/connectors');
  if (!result.ok) return actionFail(result.message);
  return actionOk({ notice: 'Saved.' });
}

/**
 * W-59: the checkers' seam for a revoked provider. The reachable production
 * path is an adapter fault in a connect flow (guardConnectorFault in
 * core/connectors/connect.ts); this action marks the state on demand, and
 * the client boundary in connector-buttons.tsx references it so the build
 * registers it in the server-action manifest. Checkers trigger it by
 * POSTing the action directly with kind=<connector kind>; no app code
 * calls it.
 *
 * @public — used by the checkers' recipe, not by app code.
 */
export async function revokeConnectorAction(
  formData: FormData,
): Promise<ActionResult<ConnectPayload>> {
  const gate = await writableContext('connector_revoke');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const kind = String(formData.get('kind') ?? '');
  // Zod, not a bare predicate: the same closed set, parsed —
  // and the narrowed kind is what reaches the service.
  const parsedKind = z.enum(CONNECTOR_KINDS).safeParse(kind);
  if (!parsedKind.success) return actionFail('Unknown connector.');
  await markConnectorNeedsAttention(db, {
    organizationId,
    kind: parsedKind.data,
    actorUserId: userId,
  });
  revalidatePath('/connectors');
  return actionOk({});
}

/**
 * Sync now (decision D-04): pull the connected Gmail support
 * address's new mail on demand. On Vercel Hobby the poll runs once a
 * day, so this is the freshness lever a person holds — the card's copy
 * says mail imports on demand and once a day. The send sweep rides the
 * same request through the kick: a person actively asking for mail is
 * also the moment a due reply should go out.
 */
export async function syncGmailNowAction(): Promise<ActionResult<{ stored: number }>> {
  const { db, organizationId } = await requireWorkspaceContext();
  try {
    const result = await syncGmailWorkspace(db, organizationId);
    after(() => runSendKick(db));
    revalidatePath('/connectors');
    return actionOk({ stored: result.stored });
  } catch (error) {
    // The failure is the person's to retry, so it is logged here and
    // answered with the card's plain words — never swallowed, never a
    // raw error in the toast.
    console.error('sync now: the Gmail sync failed.', error);
    return actionFail(SYNC_NOW_ERROR);
  }
}
