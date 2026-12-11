/**
 * Setup's service (W-5..W-10): workspace creation on first sign-in, the
 * Gmail consent round-trip, Ami's first read, the leash choices and the
 * release. Route handlers call these; every db and adapter touch lives here
 * or below (src/data-access, src/integrations).
 */
import {
  buildGmailConsentUrl,
  buildGmailState,
  exchangeGmailCode,
  verifyGmailState,
} from '@/integrations/gmail/oauth';
import { createGmailConnector } from '@/integrations/gmail';
import { createSignupAlertSender } from '@/integrations/signup-alert';
import type { SignupAlertSender } from '@/integrations/signup-alert/types';
import { createAmiModel } from '@/integrations/ami';
import {
  resolveAdapterMode,
  assertNotEmulatedOnDeployed,
  type AdapterMode,
} from '@/integrations/modes';
import { getEnv, type Env } from '@/env';
import { saveConnectorCredentials } from '../connectors/credentials';
import { recordSecurityEvent } from '@/data-access/security-events';
import { connectorEventDetail } from '@/core/security/events';
import { CredentialDecryptionError } from '../connectors/crypto';
import { ensureFreshGmailToken } from '../connectors/gmail-token';
import type { AnyDb } from '@/data-access/types';
import {
  findUserIdByEmail,
  firstFreeSlug,
  getConnector,
  insertOrganization,
  insertOwnerMember,
  insertPigeonholes,
  listOrganizationsForUser,
  listPigeonholes,
  updateOrganization,
  updatePigeonholeAutonomy,
  type ConnectorRow,
  type OrganizationRow,
} from '@/data-access/setup';
import {
  BUILTIN_PIGEONHOLES,
  builtinPigeonholeNameKey,
  seedAutonomyFor,
} from './builtin-pigeonholes';
import { slugifyWorkspaceName, workspaceNameForEmail } from './naming';
import { isReservedHole } from '@/core/ami/autonomy';
import {
  isValidSupportAddress,
  SUPPORT_ADDRESS_ERROR,
  GMAIL_CONSENT_ERROR,
  SETUP_READ_ERROR,
  MAIL_PREVIEW_ERROR,
} from '@/core/shared/text';
import { SignedStateError } from '@/integrations/signed-state';
import { getOrganization } from '@/data-access/workspace';
import { readingModeForWorkspace } from '@/core/ami/connectors';
import { sortRecentMail, type SortRead } from './read';
import { recentPreviewRows, type RecentMailPreviewRow } from './preview';
import { isBackfillChoice, runPastMailBackfill } from '@/core/gmail-sync/backfill';
import { releaseGmailBackfillClaim, stampGmailBackfillRan } from '@/data-access/gmail-sync';

export type { SortRead, RecentMailPreviewRow };

// Re-exported for app-layer tests (app may not import integrations
// directly); the Gmail callback route tests build real signed states
// through this alias.
export { buildGmailState };

/** The sentence step 2 shows when no usable mailbox is connected (W-8). */
export const NO_MAILBOX_ERROR = 'Connect your support inbox first.';

/**
 * The sentence for the broken connect's row shape — the connector says
 * connected but no consent token was ever stored (the production
 * CredentialModeError, 2026-12-09). It is an error, not the empty-mailbox
 * state, so a dead connection is never dressed up as an honest empty inbox.
 */
export const MISSING_CONSENT_TOKEN_ERROR =
  'Gmail is connected but its consent token is missing. Connect Gmail again to mint one.';

/**
 * The refusal for consenting the wrong Google account (2026-12-09): it
 * names both addresses so the person can see exactly what they picked and
 * what they meant to pick. No connector row is written for an unverified
 * account.
 */
function gmailAccountMismatchError(
  grantedEmail: string | undefined,
  supportAddress: string,
): string {
  if (!grantedEmail) {
    return `Google did not report which account consented, so it cannot be checked against your support address (${supportAddress}). Nothing was stored — connect Gmail again and choose ${supportAddress} in Google's account chooser.`;
  }
  return `Google connected ${grantedEmail}, but your support address is ${supportAddress}. Nothing was stored — connect Gmail again and choose ${supportAddress} in Google's account chooser.`;
}

/**
 * The refusal when the support address is already held by another workspace
 * (audit finding 4's unique index). A sentence for step 1, never a raw
 * Postgres unique-violation.
 */
const SUPPORT_ADDRESS_TAKEN_ERROR =
  'That support address is already connected to another workspace. Use a different address.';

const STATE_MISSING_ADDRESS_ERROR =
  'That connection was started without a support address. Start again from step 1.';

/**
 * The refusal when the consented mailbox is the sign-in identity of a
 * DIFFERENT Pigeon user (the Dec 10 session-takeover repro):
 * completing such a connect would hand another person's Google account to
 * this workspace, and the checker's walk showed the trip turning into a
 * sign-in as that user instead. Nothing is stored; the sentence is the
 * honest way out — a mailbox account, or sign in as that user first.
 */
export const GMAIL_IDENTITY_IS_PIGEON_USER_ERROR =
  'That Google account is already a Pigeon account, so it cannot be a support mailbox. Nothing was stored — connect Gmail with a mailbox Google account, or sign in as that user first.';

/** Where a Connectors-page consent trip returns: the page
 * the Connect Gmail button lives on, not the setup wizard. Success carries
 * the same one-word flag pattern the Slack callback uses. */
const CONNECTORS_RETURN_URL = '/connectors?connect=gmail-connected';
const CONNECTORS_PAGE = '/connectors';

/**
 * Where a sessionless consent trip began: the callback route
 * verifies the trip's signed state before sending the browser to sign-in, so
 * the sign-in that follows returns the person to the page the trip came from
 * instead of stranding the connect. Returns undefined when the state does
 * not verify (a forged or expired state says nothing about the origin) or
 * when the trip was a setup trip (the app-group redirect already handles an
 * incomplete setup after sign-in).
 */
export function verifyConsentOrigin(
  rawState: string,
  env: Pick<Env, 'appEnv' | 'betterAuthSecret'>,
  mode?: AdapterMode,
): string | undefined {
  try {
    const resolved = mode ?? resolveAdapterMode({ appEnv: env.appEnv });
    const trip = verifyGmailState(rawState, stateSecret(env, resolved));
    return trip.connectors ? CONNECTORS_PAGE : undefined;
  } catch {
    return undefined;
  }
}

/** A Postgres 23505 rides a driver error object with a `code` field — either
 * on the error itself or on the cause drizzle wraps it in. */
function isUniqueViolation(error: unknown): boolean {
  const code = (value: unknown): string | undefined =>
    typeof value === 'object' && value !== null ? (value as { code?: string }).code : undefined;
  if (code(error) === '23505') return true;
  const cause =
    typeof error === 'object' && error !== null ? (error as { cause?: unknown }).cause : undefined;
  return code(cause) === '23505';
}

/**
 * The HMAC secret for the consent state. Emulated mode (CI/sandbox only,
 * decision 0008) may have no Better Auth secret configured; there the
 * signature only keeps the transport uniform — no real Google is ever on
 * the other end, and the callback re-derives the same mode from appEnv, so
 * a deployed environment can never accept an emulated state.
 */
const EMULATED_STATE_SECRET = 'pigeon-emulated-state-secret';

function stateSecret(env: Pick<Env, 'appEnv' | 'betterAuthSecret'>, mode: AdapterMode): string {
  if (env.betterAuthSecret) return env.betterAuthSecret;
  return mode === 'emulated' ? EMULATED_STATE_SECRET : '';
}

/**
 * The read's result. `notConnected` marks the honest empty-mailbox state —
 * no Gmail connector at all — so step 2 can render its onboarding copy
 * instead of an error. A connected row without a consent token is NOT that
 * state: it is a broken connect, returned as a sentence (see
 * MISSING_CONSENT_TOKEN_ERROR). Every other failure comes back as a
 * sentence, never a thrown error: the read runs inside a server action,
 * and a throw is an HTTP 500 (the mailbox-read 500, 2026-12-09).
 */
export type SetupReadResult =
  { organization: OrganizationRow; read: SortRead } | { error: string; notConnected?: true };

/**
 * Connected means a row exists with state 'connected' — nothing more. In a
 * real mode the row must ALSO carry the consent token the callback stored;
 * a connected row without one is the broken connect, returned as its own
 * error from `runSetupRead`, not this empty state. Inlined in
 * `runSetupRead` (not a helper) so TypeScript keeps the narrowing for the
 * adapter calls.
 */
const NOT_CONNECTED = { error: NO_MAILBOX_ERROR, notConnected: true } as const;

/** The setup steps, in the prototype's order (W-6). */
export const SETUP_STEPS = ['Your inbox', 'Pigeonholes', 'Connectors', 'The leash'] as const;
export type SetupStep = 1 | 2 | 3 | 4;

/** The leash levels step 4 offers (W-9). The tune page (W-28) reuses them. */
const AUTONOMY_LEVELS = ['draft_only', 'ask_first', 'send'] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

export function isAutonomyLevel(value: string): value is AutonomyLevel {
  return (AUTONOMY_LEVELS as readonly string[]).includes(value);
}

/** The persisted step is a raw integer from the row; clamp it to the four. */
export function asSetupStep(value: number): SetupStep {
  return (value >= 1 && value <= 4 ? value : 1) as SetupStep;
}

/**
 * W-5: a first sign-in with no workspace creates one — named by the rule
 * (Acme from ops@acme.example, Sam's workspace from a personal address),
 * seeded with the eight built-in pigeonholes, owner-membered to the user,
 * parked on setup step 1. An existing membership is returned untouched, so
 * the flow is idempotent across sign-ins. On creation (never on the
 * untouched return) the team channel gets the sign-up alert.
 */
/**
 * The first-sign-in workspace bootstrap (W-5): find the person's workspace
 * or create it with its owner membership and pigeonholes.
 *
 * Plain here — core stays framework-free (the boundary rule). The request-
 * scoped cache() wrapper that the create edge shares lives in
 * src/auth/workspace.ts; outside a server render it calls
 * straight through, so tests keep their fresh behavior.
 *
 * S-3 (the account-deletion re-walk's F-B): this function is the product's
 * one workspace-creation edge, and its production callers are pinned by
 * the boundaries guard test (src/testing/creation-edge-boundaries.test.ts):
 * only the create-or-join screen's action calls it. Page renders resolve a
 * workspace and route a person with none to /start instead of creating —
 * the auto-create here used to spawn phantom workspaces at onboarding and
 * silently respawn one after the last deletion.
 */
export async function ensureWorkspaceForUser(
  db: AnyDb,
  user: { id: string; email: string },
  input?: {
    /** Test override: the scripted double stands in for the alert sender. */
    signupAlertEmulated?: SignupAlertSender;
    /**
     * The workspace name the person typed on the create-or-join screen.
     * Absent falls back to the email-derived rule (W-5).
     */
    workspaceName?: string;
  },
): Promise<OrganizationRow> {
  const existing = await listOrganizationsForUser(db, user.id);
  const first = existing[0];
  if (first) return first;

  const name = input?.workspaceName?.trim() || workspaceNameForEmail(user.email);
  const slug = await firstFreeSlug(db, slugifyWorkspaceName(name));
  // W-5: org, owner membership and the eight pigeonholes commit together —
  // a half-created workspace would sign nobody in and break every count.
  let organization: OrganizationRow;
  try {
    organization = await db.transaction(async (tx) => {
      const created = await insertOrganization(tx, { name, slug });
      await insertOwnerMember(tx, { organizationId: created.id, userId: user.id });
      await insertPigeonholes(
        tx,
        created.id,
        BUILTIN_PIGEONHOLES.map((hole, index) => ({
          name: hole.name,
          nameKey: builtinPigeonholeNameKey(hole.key),
          description: hole.description,
          color: hole.color,
          autonomy: hole.defaultAutonomy,
          sortOrder: index,
        })),
      );
      return created;
    });
  } catch (error) {
    // The S-1 parallel render can race this create against itself: the
    // (app) layout and the page (or two requests in a sign-in's redirect
    // chain) each read no workspace, each pick the same first free slug,
    // and the loser's insert hits the slug unique index — a Postgres 23505
    // that used to escape the server render as a client React #441 (the
    // Dec 10 settings-screen console error). The winner's membership is
    // the answer: re-read and resolve to it instead of crashing the
    // render. The alert below stays on the true creator only.
    if (isUniqueViolation(error)) {
      const winner = await listOrganizationsForUser(db, user.id);
      if (winner[0]) return winner[0];
    }
    throw error;
  }

  // The sign-up alert fires only on creation, strictly after the
  // workspace rows are committed: a Slack delay never delays workspace
  // creation, and the fail-safe sender never rejects, so it cannot fail
  // sign-up.
  const signupAlert =
    input?.signupAlertEmulated ??
    createSignupAlertSender({ webhookUrl: getEnv().slackSignupWebhookUrl });
  await signupAlert.notifyWorkspaceSignup({
    workspaceName: organization.name,
    actorEmail: user.email,
    signedUpAt: organization.createdAt.toISOString(),
  });
  return organization;
}

/** The org's setup snapshot: the row, its holes, and the Gmail connector. */
export interface SetupState {
  organization: OrganizationRow;
  pigeonholes: Awaited<ReturnType<typeof listPigeonholes>>;
  gmail: ConnectorRow | undefined;
  /** True when "Release Ami" has finished setup (W-10's redirect half). */
  finished: boolean;
}

export async function getSetupState(
  db: AnyDb,
  organizationId: string,
): Promise<SetupState | undefined> {
  const organization = await getOrganization(db, organizationId);
  if (!organization) return undefined;
  const [pigeonholes, gmail] = await Promise.all([
    listPigeonholes(db, organizationId),
    getConnector(db, { organizationId, kind: 'gmail' }),
  ]);
  return { organization, pigeonholes, gmail, finished: organization.setupFinishedAt !== null };
}

/**
 * True when the signed-in workspace still owes setup: any app page redirects
 * to /onboarding while this holds (W-10's app half).
 */
export function isSetupIncomplete(state: Pick<SetupState, 'finished'>): boolean {
  return !state.finished;
}

export interface ConsentStart {
  ok: true;
  url: string;
}

export interface ConsentStartRejected {
  ok: false;
  /** The criteria's exact words for a malformed address (W-7). */
  error: string;
}

/**
 * Step 1's opening move: validate the support address (malformed input is
 * refused with the criteria's words before Google is ever opened) and return
 * the consent URL. The address is NOT persisted here (audit finding 4):
 * startConsentAction is callable at any time by any signed-in member, so a
 * row written here would route inbound mail before Google proved anything.
 * The typed address rides the HMAC-signed state instead, and
 * completeGmailConsent writes it — only after the granted account matches.
 * Real Google runs only outside emulated mode (decision 0008).
 */
export async function startGmailConsent(
  db: AnyDb,
  input: {
    mode?: AdapterMode;
    env: Pick<
      Env,
      'appEnv' | 'googleClientId' | 'googleClientSecret' | 'betterAuthSecret' | 'appUrl'
    >;
    organizationId: string;
    supportAddress: string;
    /** The trip began from a replayed wizard: the signed state
     * carries the marker so a refusal's return keeps the replay on the
     * address instead of dropping it onto the first-run flow. */
    replay?: boolean;
    /** The trip began on the Connectors page: the signed
     * state carries the marker so the callback returns to /connectors —
     * with the honest failure on a refusal — never into the setup wizard. */
    origin?: 'setup' | 'connectors';
  },
): Promise<ConsentStart | ConsentStartRejected> {
  const address = input.supportAddress.trim();
  if (!isValidSupportAddress(address)) {
    return { ok: false, error: SUPPORT_ADDRESS_ERROR };
  }
  const connectorsTrip = input.origin === 'connectors';
  const mode = input.mode ?? resolveAdapterMode({ appEnv: input.env.appEnv });
  if (mode === 'emulated') {
    // Emulated setup: no Google is opened; the callback route mints a
    // tokenless connection for the scripted double. The signed state still
    // carries the typed address, so the emulated callback writes it through
    // the same verified path as the real one.
    const state = buildGmailState(
      input.organizationId,
      address,
      stateSecret(input.env, mode),
      undefined,
      { connectors: connectorsTrip },
    );
    return {
      ok: true,
      url: `/api/connectors/gmail/callback?state=${encodeURIComponent(state)}&code=emulated`,
    };
  }
  if (!input.env.googleClientId || !input.env.googleClientSecret || !input.env.betterAuthSecret) {
    return { ok: false, error: 'Google sign-in is not configured in this environment.' };
  }
  const url = buildGmailConsentUrl(
    { googleClientId: input.env.googleClientId, googleClientSecret: input.env.googleClientSecret },
    {
      loginHint: address,
      supportAddress: address,
      organizationId: input.organizationId,
      appUrl: input.env.appUrl,
      secret: input.env.betterAuthSecret,
      replay: input.replay === true,
      connectors: connectorsTrip,
    },
  );
  return { ok: true, url };
}

export interface ConsentCallbackResult {
  ok: boolean;
  /** Where the browser goes next: step 2 on success, step 1 with an error. */
  redirectTo: string;
  error?: string;
  /**
   * The typed support address the failed trip started with: the
   * refusal hands it back so step 1 re-fills the field instead of leaving
   * the person to retype what they already said. Undefined on success (the
   * address is then the row's) and on refusals that predate state
   * verification — there is no verified address to hand back.
   */
  typedAddress?: string;
}

/**
 * The consent refusal logger: every handled refusal writes ONE
 * warning — a stable event, a stable reason code, the workspace id — and
 * never the address or any token (the mismatch sentence names two real
 * addresses; a log line is copied into tickets, so it carries none).
 * Shape: `gmail consent refused: reason=account_mismatch org=org-x`.
 */
function logConsentRefusal(reason: string, organizationId: string): void {
  console.warn(`gmail consent refused: reason=${reason} org=${organizationId}`);
}

/**
 * The typed-address return's URL param. The address is not secret
 * (the person typed it), so it rides the return query for the page to
 * re-fill the field with.
 */
const TYPED_ADDRESS_PARAM = 'address';

/**
 * The refusal's return URL: step 1, keeping the replay on the
 * address when the trip began from a replayed wizard, carrying the typed
 * address back for the field. The replay marker rides `replay=1&resumed=1`
 * — the same shape the wizard's own moves use (CK-2) — so the re-render is
 * still a replay, and the page pins step 1 while the error shows on it.
 */
function consentRefusalUrl(input: { replay: boolean; typedAddress?: string }): string {
  const params = new URLSearchParams({ step: '1' });
  if (input.replay) {
    params.set('replay', '1');
    params.set('resumed', '1');
  }
  if (input.typedAddress) params.set(TYPED_ADDRESS_PARAM, input.typedAddress);
  return `/onboarding?${params.toString()}`;
}

/**
 * Step 1's landing: verify the signed state, exchange the code for a token,
 * store the connection with its read-and-send scopes, and advance to step 2.
 * Every failure returns to step 1 with a sentence, never a stack (W-6).
 */
export async function completeGmailConsent(
  db: AnyDb,
  input: {
    mode?: AdapterMode;
    env: Pick<
      Env,
      'appEnv' | 'googleClientId' | 'googleClientSecret' | 'betterAuthSecret' | 'appUrl'
    >;
    organizationId: string;
    /** The signed-in person completing the consent: the
     * identity guard compares the consented mailbox's Pigeon account against
     * this user — a DIFFERENT user's sign-in address is refused, never
     * stored, so a connect trip can never hand another person's Google
     * account to this workspace. */
    sessionUserId: string;
    code: string | undefined;
    state: string | undefined;
    now?: number;
  },
): Promise<ConsentCallbackResult> {
  const mode = input.mode ?? resolveAdapterMode({ appEnv: input.env.appEnv });
  // A refusal's return keeps the replay on the address and hands the
  // typed address back for the field. Before the state verifies there is
  // nothing signed to read either from — that plain step-1 return is the
  // honest best (the page pins step 1 on an error landing regardless).
  const step1 = consentRefusalUrl({ replay: false });
  const refusalTo = (replay: boolean, typedAddress?: string): string =>
    consentRefusalUrl({ replay, typedAddress });
  // The verified state, hoisted so the catch's address-taken refusal can
  // still hand the typed address and replay marker back: the 23505
  // happens after verification, so both are known when it fires.
  let verifiedState: ReturnType<typeof verifyGmailState> | undefined;
  try {
    if (!input.state || !input.code) {
      // The state never arrived (a consent started outside this flow) or
      // Google returned without the code (the person refused at the
      // chooser). Nothing was verified, so nothing can be handed back —
      // but the state, when it verifies, still knows where the trip began
      // A Connectors-page trip returns to /connectors with
      // the sentence, never into the setup wizard.
      logConsentRefusal('missing_code_or_state', input.organizationId);
      let missingTripUrl = step1;
      if (input.state) {
        try {
          const trip = verifyGmailState(input.state, stateSecret(input.env, mode), input.now);
          if (trip.connectors) missingTripUrl = CONNECTORS_PAGE;
        } catch {
          // An unverifiable state says nothing about the origin; the plain
          // step-1 return stands.
        }
      }
      return {
        ok: false,
        redirectTo: missingTripUrl,
        error: 'Google did not complete the connection. Try again.',
      };
    }
    if (mode === 'emulated') {
      // The scripted double needs no token and no Google round-trip; record
      // the connection and move on. The state here is signed exactly like
      // the real one (audit finding 4): it carries the typed address, and
      // this is where the row is written — never in start.
      const state = verifyGmailState(input.state, stateSecret(input.env, mode), input.now);
      verifiedState = state;
      const connectorsTrip = state.connectors === true;
      if (state.organizationId !== input.organizationId) {
        logConsentRefusal('wrong_workspace', input.organizationId);
        return {
          ok: false,
          redirectTo: connectorsTrip ? CONNECTORS_PAGE : refusalTo(state.replay === true),
          error: 'That connection was started in a different workspace. Try again.',
        };
      }
      // The signed state is the only carrier of the typed address (audit
      // finding 4); a state without one cannot mint the write.
      if (!state.supportAddress) {
        logConsentRefusal('state_missing_address', input.organizationId);
        return {
          ok: false,
          redirectTo: connectorsTrip ? CONNECTORS_PAGE : step1,
          error: STATE_MISSING_ADDRESS_ERROR,
        };
      }
      await updateOrganization(db, input.organizationId, {
        supportAddress: state.supportAddress.toLowerCase(),
      });
      // The connected row and its security log line (issue #331) commit
      // together: a connection that fails to record never lands.
      await db.transaction(async (tx) => {
        await saveConnectorCredentials(tx, {
          organizationId: input.organizationId,
          kind: 'gmail',
          state: 'connected',
          scopes: 'read,send',
          externalAccount: 'emulated-support@example.com',
          accessToken: null,
          refreshToken: null,
          accessTokenExpiresAt: null,
        });
        await recordSecurityEvent(tx, {
          organizationId: input.organizationId,
          action: 'connector_connected',
          detail: connectorEventDetail('gmail', 'connected'),
          actorUserId: input.sessionUserId,
        });
      });
      // Step 1 keeps the user for the past-mail choice; its Continue advances.
      // A Connectors-page trip returns to the Connectors page instead — the
      // connection is made either way.
      return {
        ok: true,
        redirectTo: connectorsTrip ? CONNECTORS_RETURN_URL : '/onboarding?connected=1',
      };
    }
    if (!input.env.googleClientId || !input.env.googleClientSecret || !input.env.betterAuthSecret) {
      logConsentRefusal('not_configured', input.organizationId);
      return {
        ok: false,
        redirectTo: step1,
        error: 'Google sign-in is not configured in this environment.',
      };
    }
    const state = verifyGmailState(input.state, input.env.betterAuthSecret, input.now);
    verifiedState = state;
    const connectorsTrip = state.connectors === true;
    if (state.organizationId !== input.organizationId) {
      logConsentRefusal('wrong_workspace', input.organizationId);
      return {
        ok: false,
        redirectTo: connectorsTrip ? CONNECTORS_PAGE : refusalTo(state.replay === true),
        error: 'That connection was started in a different workspace. Try again.',
      };
    }
    const token = await exchangeGmailCode(
      {
        googleClientId: input.env.googleClientId,
        googleClientSecret: input.env.googleClientSecret,
      },
      { code: input.code, appUrl: input.env.appUrl },
    );
    // The wrong-account connect (2026-12-09) and the unproven address
    // (audit finding 4): the typed address comes from the signed state, not
    // the organization row — start never wrote it. Google's granted account
    // is checked against it BEFORE anything is stored. A mismatch (or a
    // consent whose account Google did not report) stores nothing and names
    // both addresses so the person can see what went wrong.
    const typedAddress = state.supportAddress;
    // Audit finding 4: a state that never bound an address cannot complete —
    // completing one would write an address nobody proved.
    if (!typedAddress) {
      logConsentRefusal('state_missing_address', input.organizationId);
      return { ok: false, redirectTo: step1, error: STATE_MISSING_ADDRESS_ERROR };
    }
    // From here the verified typed address survives every refusal:
    // the return lands on the replay (when the trip began as one) with the
    // field re-filled and the sentence next to it.
    const refusal = (error: string): ConsentCallbackResult => ({
      ok: false,
      // A Connectors-page trip returns to the Connectors page;
      // a setup trip keeps the replay-and-typed-address return.
      redirectTo: connectorsTrip ? CONNECTORS_PAGE : refusalTo(state.replay === true, typedAddress),
      error,
      typedAddress: connectorsTrip ? undefined : typedAddress,
    });
    const grantedEmail = token.grantedEmail?.trim().toLowerCase();
    if (grantedEmail !== typedAddress.toLowerCase()) {
      logConsentRefusal('account_mismatch', input.organizationId);
      return refusal(gmailAccountMismatchError(token.grantedEmail, typedAddress));
    }
    // The identity guard: the consented mailbox must not be
    // another Pigeon user's sign-in address. Completing such a connect would
    // hand that person's Google account to this workspace — the Dec 10
    // checker walk showed the trip ending in that user's session instead of
    // this workspace's connection. The current session is never touched:
    // nothing here calls Better Auth, nothing is stored on a refusal, and
    // the person returns to the page the trip began on. Connecting the
    // session user's OWN address stays allowed (a one-person workspace's
    // support mailbox is often its owner's sign-in address).
    const addressOwner = await findUserIdByEmail(db, typedAddress.toLowerCase());
    if (addressOwner && addressOwner.id !== input.sessionUserId) {
      logConsentRefusal('identity_is_pigeon_user', input.organizationId);
      return refusal(GMAIL_IDENTITY_IS_PIGEON_USER_ERROR);
    }
    // First proven write of the support address (audit finding 4): Google
    // consented the intended account, so this workspace may hold it. The
    // unique lower-cased index refuses a second claimant.
    await updateOrganization(db, input.organizationId, {
      supportAddress: typedAddress.toLowerCase(),
    });
    // The connected row and its security log line (issue #331) commit
    // together: a connection that fails to record never lands.
    await db.transaction(async (tx) => {
      await saveConnectorCredentials(tx, {
        organizationId: input.organizationId,
        kind: 'gmail',
        state: 'connected',
        scopes: 'read,send',
        externalAccount: token.grantedEmail,
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        // The refresh token dies of old age only if nobody tracks the access
        // token's hour (2026-12-09): store when this one stops working.
        accessTokenExpiresAt: new Date((input.now ?? Date.now()) + token.expiresIn * 1000),
      });
      await recordSecurityEvent(tx, {
        organizationId: input.organizationId,
        action: 'connector_connected',
        detail: connectorEventDetail('gmail', 'connected'),
        actorUserId: input.sessionUserId,
      });
    });
    // Step 1 keeps the user for the past-mail choice; its Continue advances.
    // A Connectors-page trip returns to the Connectors page instead — the
    // connection is made either way.
    return {
      ok: true,
      redirectTo: connectorsTrip ? CONNECTORS_RETURN_URL : '/onboarding?connected=1',
    };
  } catch (error) {
    // verifyGmailState and exchangeGmailCode throw sentences meant for the
    // user (expired state, failed exchange); say them and go back to step 1.
    // A second claim on a held support address is a Postgres 23505 from the
    // unique index (audit finding 4) — also a sentence, never a stack.
    if (isUniqueViolation(error)) {
      logConsentRefusal('address_taken', input.organizationId);
      // The address was verified against this workspace's signed
      // state before the write was attempted, so the refusal hands it back
      // even though the 23505 came from the database, not the state check.
      // A Connectors-page trip returns to the Connectors page instead.
      const state = verifiedState;
      const connectorsTrip = state?.connectors === true;
      return {
        ok: false,
        redirectTo: connectorsTrip
          ? CONNECTORS_PAGE
          : refusalTo(state?.replay === true, state?.supportAddress ?? undefined),
        error: SUPPORT_ADDRESS_TAKEN_ERROR,
        typedAddress: connectorsTrip ? undefined : state?.supportAddress,
      };
    }
    // the raw exchange failure — a Google status line, a driver
    // message — stays in the server log; the person reads the fixed sentence.
    // A SignedStateError is our own designed copy (expired state, bad
    // signature) and keeps saying what actually happened.
    if (!(error instanceof SignedStateError)) {
      console.error('gmail consent callback failed.', error);
      return { ok: false, redirectTo: step1, error: GMAIL_CONSENT_ERROR };
    }
    // The state's own failure (expired, forged, malformed) is a handled
    // refusal with its own code —: it must land in the log like the
    // rest. A failed state cannot be read for its address, so the
    // return is the plain step 1.
    logConsentRefusal(error.code, input.organizationId);
    return { ok: false, redirectTo: step1, error: error.message };
  }
}

/**
 * Step 2's read (W-8): with Gmail connected, fetch recent mail through the
 * mode's connector, sort it through the mode's Ami, persist the tallies, and
 * return them. Emulated mode uses the scripted doubles; a deployed
 * environment uses the real adapters (W-7's token, the gateway key).
 */
export async function runSetupRead(
  db: AnyDb,
  input: {
    mode?: AdapterMode;
    env: Pick<Env, 'appEnv' | 'aiGatewayApiKey' | 'aiGatewayModel'>;
    organizationId: string;
    gmailEmulated?: Parameters<typeof createGmailConnector>[1];
    amiEmulated?: Parameters<typeof createAmiModel>[1];
  },
): Promise<SetupReadResult> {
  const organization = await getOrganization(db, input.organizationId);
  if (!organization) return { error: 'Workspace not found.' };
  const gmail = await getConnector(db, { organizationId: input.organizationId, kind: 'gmail' });
  const mode = input.mode ?? resolveAdapterMode({ appEnv: input.env.appEnv });
  // Decision 0008's guard: a deployed environment never reads mail through
  // the emulated double, however the mode was chosen.
  assertNotEmulatedOnDeployed({ appEnv: input.env.appEnv }, mode);
  // Emulated mode needs no consent token (the scripted double reads a
  // scripted inbox). No connected row is the honest empty-mailbox state; a
  // connected row without its token is a broken connect — the production
  // CredentialModeError shape — and must be said, not dressed up as an
  // empty inbox (2026-12-09).
  if (!gmail || gmail.state !== 'connected') {
    return NOT_CONNECTED;
  }
  try {
    // 2026-12-09: an expired consent token is refreshed through the row's
    // refresh token before the read, inside the same try — a refused
    // refresh surfaces here as the connection error it is.
    const accessToken =
      mode === 'emulated'
        ? undefined
        : await ensureFreshGmailToken(db, input.organizationId, {
            throwOnDecryptionError: true,
          });
    if (mode !== 'emulated' && !accessToken) {
      return { error: MISSING_CONSENT_TOKEN_ERROR };
    }
    const connector = createGmailConnector(mode, input.gmailEmulated, {
      accessToken,
    });
    const holes = await listPigeonholes(db, input.organizationId);
    const ami = createAmiModel(mode, input.amiEmulated, {
      apiKey: input.env.aiGatewayApiKey,
      model: input.env.aiGatewayModel,
      pigeonholes: holes.map((hole) => ({
        id: hole.id,
        name: hole.name,
        description: hole.description,
      })),
      // The setup read sorts the customer's own pasted mail, so it redacts
      // like every other model path (issue #333).
      readingMode: readingModeForWorkspace(organization),
    });
    const messages = await connector.fetchMessages();
    const read = await sortRecentMail(
      messages,
      ami,
      (id) => holes.find((hole) => hole.id === id)?.name ?? id,
    );
    return { organization, read };
  } catch (error) {
    // The read runs inside a server action: an uncaught adapter failure
    // (missing consent token, Gmail API error, Ami sort failure) becomes an
    // HTTP 500. Every failure here is a sentence for step 2, never a 500
    // (the mailbox-read 500, 2026-12-09). the sentence is fixed
    // — the raw provider or model error is logged, never surfaced.
    if (error instanceof CredentialDecryptionError) {
      console.error('setup mailbox read failed: credential decryption failed', {
        organizationId: error.organizationId,
        kind: error.kind,
        reason: error.reason,
      });
    } else {
      console.error('setup mailbox read failed.', error);
    }
    return { error: SETUP_READ_ERROR };
  }
}

/**
 * Step 1's past-mail preview (the hardcoded-samples defect, 2026-12-09):
 * the connected branch of "Bring in past mail?" fetches the mailbox's real
 * recent messages through the same connector the step-2 read uses — the
 * one `fetchMessages` call, up to 50 INBOX messages — and returns a
 * newest-first handful for the list. Nothing is persisted, no Ami sort
 * runs. The same honest states as the read: no connector row is the
 * empty-mailbox state, a connected row without its token is the broken
 * connect's sentence, and every adapter failure comes back as a sentence,
 * never a throw (the preview runs inside a server action).
 */
export type RecentMailPreviewResult =
  { messages: RecentMailPreviewRow[] } | { error: string; notConnected?: true };

export async function fetchRecentMailPreview(
  db: AnyDb,
  input: {
    mode?: AdapterMode;
    env: Pick<Env, 'appEnv'>;
    organizationId: string;
    gmailEmulated?: Parameters<typeof createGmailConnector>[1];
  },
): Promise<RecentMailPreviewResult> {
  const gmail = await getConnector(db, { organizationId: input.organizationId, kind: 'gmail' });
  const mode = input.mode ?? resolveAdapterMode({ appEnv: input.env.appEnv });
  assertNotEmulatedOnDeployed({ appEnv: input.env.appEnv }, mode);
  if (!gmail || gmail.state !== 'connected') {
    return NOT_CONNECTED;
  }
  try {
    const accessToken =
      mode === 'emulated'
        ? undefined
        : await ensureFreshGmailToken(db, input.organizationId, {
            throwOnDecryptionError: true,
          });
    if (mode !== 'emulated' && !accessToken) {
      return { error: MISSING_CONSENT_TOKEN_ERROR };
    }
    const connector = createGmailConnector(mode, input.gmailEmulated, {
      accessToken,
    });
    const messages = await connector.fetchMessages();
    return { messages: recentPreviewRows(messages) };
  } catch (error) {
    // a fixed sentence for the person; the raw provider error
    // goes to the server log.
    if (error instanceof CredentialDecryptionError) {
      console.error('past-mail preview fetch failed: credential decryption failed', {
        organizationId: error.organizationId,
        kind: error.kind,
        reason: error.reason,
      });
    } else {
      console.error('past-mail preview fetch failed.', error);
    }
    return { error: MAIL_PREVIEW_ERROR };
  }
}

/**
 * Step 4's write (W-9): set one pigeonhole's leash level. Unknown levels are
 * refused loudly — the UI only offers the three.
 */
export async function setAutonomy(
  db: AnyDb,
  input: { organizationId: string; pigeonholeId: string; level: string },
): Promise<void> {
  if (!isAutonomyLevel(input.level)) {
    throw new Error(`Unknown leash level: ${input.level}`);
  }
  await updatePigeonholeAutonomy(db, {
    organizationId: input.organizationId,
    pigeonholeId: input.pigeonholeId,
    autonomy: input.level,
  });
}

/** The step-1 "Bring in past mail?" choices (W-6). */
const PAST_MAIL_CHOICES = ['from_now_on', 'last_7_days', 'last_30_days'] as const;
export type PastMailChoice = (typeof PAST_MAIL_CHOICES)[number];
/** The tuple itself, for edge-side Zod enums. */
export { PAST_MAIL_CHOICES };

export function isPastMailChoice(value: string): value is PastMailChoice {
  return (PAST_MAIL_CHOICES as readonly string[]).includes(value);
}

/**
 * The step-1 past-mail decision, recorded with the advance to step 2 (W-6),
 * with the window backfill it selects: a last-7/30-days choice
 * imports that window through the sync's intake path BEFORE the choice
 * persists — a saved choice means the backfill ran, so a failure surfaces
 * as the action's error and a re-click re-runs it, deduping on the provider
 * message id. An unchanged re-save skips the backfill (already imported);
 * a changed choice re-runs for the new window. Unknown choices are refused
 * loudly — the UI only offers the three.
 */
export async function savePastMailChoice(
  db: AnyDb,
  input: {
    organizationId: string;
    choice: PastMailChoice;
    /** The app env, for the mode the action runs under (like the reads). */
    env?: Pick<Env, 'appEnv'>;
    /** Test override of the resolved mode. */
    mode?: AdapterMode;
    /** Test override: stands in for the real backfill runner. */
    backfill?: typeof runPastMailBackfill;
  },
): Promise<void> {
  if (!isPastMailChoice(input.choice)) {
    throw new Error(`Unknown past-mail choice: ${input.choice}`);
  }
  const mode = input.mode ?? resolveAdapterMode({ appEnv: input.env?.appEnv ?? 'production' });
  if (isBackfillChoice(input.choice) && mode !== 'emulated') {
    const organization = await getOrganization(db, input.organizationId);
    if (organization && organization.setupPastMailChoices !== input.choice) {
      const backfill = input.backfill ?? runPastMailBackfill;
      const result = await backfill(db, input.organizationId, input.choice, { mode });
      // The backfill marker rides a run that covered its WHOLE window —
      // the same rule the sync cycle's rerun follows. A pass the budget
      // stopped before the window was exhausted releases the marker
      // instead: the sync cycle's C2 rerun (which fires once setup is
      // finished) re-claims and continues it, deduping what stored.
      if (result.ran && result.completed) {
        await stampGmailBackfillRan(db, input.organizationId);
      } else if (result.ran) {
        await releaseGmailBackfillClaim(db, input.organizationId);
      }
    }
  }
  await updateOrganization(db, input.organizationId, {
    setupPastMailChoices: input.choice,
    setupStep: 2,
  });
}

/**
 * Step 4's last click (W-9, W-10): the chosen starting autonomy applies to
 * the pigeonholes still sitting on their seed defaults (the prototype's
 * step 4 is one choice for the whole workspace — "Pick a starting point for
 * every pigeonhole"), then the leash comes off and setup is finished.
 * Unknown levels are refused loudly — the UI only offers the three.
 *
 * A replay never overwrites an autonomy level an owner set in
 * Pigeonholes settings (W-45's edit dialog writes it straight onto the row,
 * away from its seed default) — the bulk set reaches only the untouched
 * defaults. The updates commit together with the setup-finished stamp.
 */
export async function releaseAmi(
  db: AnyDb,
  organizationId: string,
  input: { startingAutonomy: string },
  now: Date = new Date(),
): Promise<void> {
  if (!isAutonomyLevel(input.startingAutonomy)) {
    throw new Error(`Unknown leash level: ${input.startingAutonomy}`);
  }
  const holes = await listPigeonholes(db, organizationId);
  // CK-2 retest (2026-12-09): the seed-default read alone mistook a team
  // that deliberately re-chose the starting level in Pigeonholes settings
  // for one that never touched the hole, and rewrote it. A level change in
  // settings marks the hole tuned, and a tuned hole is never rewritten —
  // even when it sits back on its starting level. A legacy row with no
  // flag behaves as before: only one still on its seed default is set.
  // A-11: the sweep also never reaches the reserved holes — Shooed's No
  // reply and Needs a human's Never Ami are the product's word that Ami
  // never drafts or sends there, so the starting choice never overwrites
  // one, even while it still sits at its seed default.
  const atSeedDefault = holes.filter(
    (hole) =>
      !hole.tuned &&
      hole.autonomy === seedAutonomyFor(hole.nameKey) &&
      // A-11 by identity, not stored level: a legacy Draft only on a
      // reserved hole must not let the starting choice overwrite it (the
      // Dec 10 production finding on #247).
      !isReservedHole(hole.nameKey),
  );
  await db.transaction(async (tx) => {
    for (const hole of atSeedDefault) {
      await updatePigeonholeAutonomy(tx, {
        organizationId,
        pigeonholeId: hole.id,
        autonomy: input.startingAutonomy,
      });
    }
  });
  await updateOrganization(db, organizationId, { setupFinishedAt: now });
}

/**
 * Progress navigation (W-6): back works, any visited step can be reopened,
 * and a reload reads the same row. Callers gate forward jumps to steps the
 * workspace has actually reached.
 */
export async function goToSetupStep(
  db: AnyDb,
  input: { organizationId: string; step: number },
): Promise<void> {
  if (input.step < 1 || input.step > 4) {
    throw new Error(`Setup step out of range: ${input.step}`);
  }
  await updateOrganization(db, input.organizationId, { setupStep: input.step });
}
