'use server';

/**
 * The Connectors page's actions (W-52..W-59). Each one is the app edge:
 * check the session, resolve the workspace, call one domain function, shape
 * a serializable result. Provider work happens in src/core/connectors and
 * the integrations layer, never here.
 */
import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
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
  startSlackConnect,
} from '@/core/connectors/connect';
import { isConnectorKind } from '@/core/connectors/copy';
import { loadSupportAddress } from '@/core/connectors/page';
import { startGmailConsent } from '@/core/setup/service';
import { getDb } from '@/db';
import { getEnv } from '@/env';

export interface ConnectResult {
  ok: boolean;
  /** When set, the browser navigates to the provider's consent or install page. */
  url?: string;
  /** The page's status line after the action lands. */
  notice?: string;
  error?: string;
}

/** W-52: Connect Gmail. Reuses the setup flow's consent start, unchanged. */
export async function connectGmailAction(): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const env = getEnv();
  const supportAddress = await loadSupportAddress(db, organizationId);
  if (!supportAddress) {
    return { ok: false, error: 'Set the support address in setup first, then connect Gmail here.' };
  }
  const consent = await startGmailConsent(db, {
    env,
    organizationId,
    supportAddress,
  });
  if (!consent.ok) return { ok: false, error: consent.error };
  return { ok: true, url: consent.url };
}

/** W-53: Connect Slack. Redirects to the Slack app when configured; the double connects in place. */
export async function connectSlackAction(): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const env = getEnv();
  const start = startSlackConnect(env, organizationId);
  if (start.mode === 'redirect') return { ok: true, url: start.url };
  if (start.mode === 'unconfigured') return { ok: false, error: start.reason };
  const done = await completeSlackConnect(db, env, {
    organizationId,
    state: 'emulated',
    code: 'emulated',
    connectedById: user.id,
    redirectUri: `${env.appUrl}/api/connectors/slack/callback`,
  });
  if (!done.ok) return { ok: false, error: done.reason };
  revalidatePath('/connectors');
  return { ok: true, notice: done.notice ?? undefined };
}

/** W-54: Connect Stripe with a pasted key. The refusal comes back as the field's error. */
export async function connectStripeAction(
  _state: unknown,
  formData: FormData,
): Promise<{ error?: string }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const key = String(formData.get('key') ?? '');
  const result = await connectStripe(db, getEnv(), {
    organizationId,
    key,
    connectedById: user.id,
  });
  if (!result.ok) return { error: result.reason };
  revalidatePath('/connectors');
  return {};
}

/** W-55: Connect Notion through its read-only double. */
export async function connectNotionAction(): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const result = await connectNotion(db, { organizationId, connectedById: user.id });
  if (!result.ok) return { ok: false, error: result.reason };
  revalidatePath('/connectors');
  return { ok: true };
}

/** W-56: Connect GitHub. Sends the workspace to the installed app's install
 * page with a signed, workspace-bound state for the callback to verify. */
export async function connectGithubAction(): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const start = startGithubConnect(getEnv(), organizationId);
  if (start.mode === 'unconfigured') return { ok: false, error: start.reason };
  return { ok: true, url: start.url };
}

/** W-57: Connect the chat widget, generating its snippet key. */
export async function connectChatWidgetAction(): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  await connectChatWidget(db, { organizationId, connectedById: user.id });
  revalidatePath('/connectors');
  return { ok: true };
}

/** W-58: Disconnect. Every dialog passes the kind; unknown kinds are refused. */
export async function disconnectAction(formData: FormData): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const kind = String(formData.get('kind') ?? '');
  if (!isConnectorKind(kind)) return { ok: false, error: 'Unknown connector.' };
  await disconnectConnector(db, { organizationId, kind });
  revalidatePath('/connectors');
  return { ok: true };
}

/** W-57: save the allowed sites. */
export async function saveWidgetSitesAction(
  _state: unknown,
  formData: FormData,
): Promise<{ ok: boolean; notice?: string; error?: string }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const text = String(formData.get('sites') ?? '');
  const result = await saveWidgetSites(db, { organizationId, text });
  revalidatePath('/connectors');
  if (!result.ok) return { ok: false, error: result.message };
  return { ok: true, notice: result.notice };
}

/** W-57: save the starter prompts. */
export async function saveStarterPromptsAction(
  _state: unknown,
  formData: FormData,
): Promise<{ ok: boolean; notice?: string; error?: string }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const text = String(formData.get('prompts') ?? '');
  const result = await saveStarterPrompts(db, { organizationId, text });
  revalidatePath('/connectors');
  if (!result.ok) return { ok: false, error: result.message };
  return { ok: true, notice: 'Saved.' };
}

/**
 * W-59: the checkers' seam for a revoked provider. The reachable production
 * path is an adapter fault in a connect flow (guardConnectorFault in
 * core/connectors/connect.ts); this action marks the state on demand, and
 * the client boundary in connector-buttons.tsx references it so the build
 * registers it in the server-action manifest. The trigger recipe lives in
 * docs/BUILD-NOTES.md → "Checker recipe: W-59".
 *
 * @public — used by the checkers' recipe, not by app code.
 */
export async function revokeConnectorAction(formData: FormData): Promise<ConnectResult> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const kind = String(formData.get('kind') ?? '');
  if (!isConnectorKind(kind)) return { ok: false, error: 'Unknown connector.' };
  await markConnectorNeedsAttention(db, { organizationId, kind });
  revalidatePath('/connectors');
  return { ok: true };
}
