/**
 * The real Gmail adapter (W-7, W-52): reads the connected mailbox and sends
 * replies through the Gmail REST API with the consent token. List and metadata
 * calls only ask for what the read needs; send posts the reply into the
 * existing thread. fetch is injected so tests run offline.
 */
import type { IncomingEmail, GmailConnector, SendReplyResult } from './types';
import { fetchWithDeadline } from '../deadline';

export interface GmailApiOptions {
  accessToken: string;
  fetchImpl?: typeof fetch;
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

/**
 * The Gmail request deadline (the /onboarding 504, T7, 2026-12-08): a Gmail
 * call that never settles used to hold /onboarding's render open until the
 * function was killed at maxDuration. Every Gmail request now races this
 * budget; a timed-out call rejects like any other failure.
 */
const GMAIL_TIMEOUT_MS = 10_000;

interface GmailMessageListResponse {
  messages?: { id: string; threadId: string }[];
}

interface GmailMessageResponse {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: { name: string; value: string }[];
    body?: { data?: string };
  };
}

/**
 * The sync read's shapes (OD-5): a history listing and a full-format
 * message. Only the fields the sync consumes are typed; Gmail returns
 * more.
 */
interface GmailHistoryListResponse {
  history?: {
    id: string;
    messages?: { id: string; threadId: string }[];
  }[];
  historyId?: string;
}

interface GmailFullMessageResponse extends GmailMessageResponse {
  payload?: {
    headers?: { name: string; value: string }[];
    body?: { data?: string };
    parts?: {
      mimeType?: string;
      body?: { data?: string };
    }[];
  };
}

/** The newest inbox messages, oldest-first, as Pigeon's read expects them. */
export async function fetchGmailInbox(
  options: GmailApiOptions,
  max = 50,
): Promise<IncomingEmail[]> {
  const doFetch = options.fetchImpl ?? fetch;
  const listResponse = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/messages?maxResults=${max}&labelIds=INBOX`,
    {
      headers: authHeaders(options.accessToken),
    },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail list did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (!listResponse.ok) {
    throw new Error(`Gmail list failed (${listResponse.status}).`);
  }
  const list = (await listResponse.json()) as GmailMessageListResponse;
  const ids = list.messages ?? [];
  const fetched = await Promise.all(
    ids.map((entry) => fetchGmailMessage(options, entry.id, doFetch)),
  );
  return fetched.filter((message): message is IncomingEmail => message !== null);
}

async function fetchGmailMessage(
  options: GmailApiOptions,
  id: string,
  doFetch: typeof fetch,
): Promise<IncomingEmail | null> {
  const response = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
    {
      headers: authHeaders(options.accessToken),
    },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail message ${id} did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (!response.ok) {
    throw new Error(`Gmail message ${id} failed (${response.status}).`);
  }
  return parseGmailMessage((await response.json()) as GmailMessageResponse);
}

/**
 * Maps one Gmail message onto Pigeon's incoming email shape. Returns null for
 * a message with no sender — a draft or a calendar invite — which no
 * conversation can come from.
 */
export function parseGmailMessage(raw: GmailMessageResponse): IncomingEmail | null {
  const headers = raw.payload?.headers ?? [];
  const header = (name: string) =>
    headers.find((entry) => entry.name.toLowerCase() === name.toLowerCase())?.value ?? '';
  const from = header('From');
  if (!from) return null;
  return {
    threadId: raw.threadId,
    from,
    to: header('To'),
    subject: header('Subject'),
    body: raw.snippet ?? '',
    receivedAt:
      header('Date') || (raw.internalDate ? new Date(Number(raw.internalDate)).toUTCString() : ''),
  };
}

/** Sends the reply into the thread, as the W-52 scope allows. */
export async function sendGmailReply(
  options: GmailApiOptions,
  request: { to: string; subject: string; threadId?: string; text: string },
): Promise<SendReplyResult> {
  const doFetch = options.fetchImpl ?? fetch;
  const raw = [
    `To: ${request.to}`,
    `Subject: ${request.subject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    request.text,
  ].join('\r\n');
  const response = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/messages/send`,
    {
      method: 'POST',
      headers: { ...authHeaders(options.accessToken), 'content-type': 'application/json' },
      body: JSON.stringify({
        raw: base64Url(raw),
        ...(request.threadId ? { threadId: request.threadId } : {}),
      }),
    },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail send did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (!response.ok) {
    return { ok: false, reason: `Gmail send failed (${response.status}).` };
  }
  return { ok: true, sentAt: new Date().toISOString() };
}

function base64Url(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64url');
}

function authHeaders(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` };
}

/** The GmailConnector a real consent token produces. */
export function createGmailApiConnector(options: GmailApiOptions): GmailConnector {
  return {
    async fetchMessages() {
      return fetchGmailInbox(options);
    },
    async sendReply(request) {
      // W-39: the connector's send rides the reply API helper with the full
      // request — thread, recipient, subject and body — that the caller
      // (core's dispatch) assembles from the conversation.
      return sendGmailReply(options, request);
    },
  };
}

/**
 * The sync read (OD-5, D1/D5): every mailbox change after a stored history
 * cursor, as Gmail message ids, plus the newest history id to store as the
 * next cursor. `users.history.list` with a `startHistoryId` replays every
 * change after that cursor; only messages added to the mailbox
 * (`messageAdded`) matter for intake — labels moved or deleted are not
 * new mail. A 404 means the cursor predates Gmail's retention window
 * (roughly 30 days of history): the caller re-initializes from a full
 * list, never silently skips.
 */
export async function listGmailHistory(
  options: GmailApiOptions,
  startHistoryId: string,
): Promise<{ messageIds: string[]; nextHistoryId: string | undefined }> {
  const doFetch = options.fetchImpl ?? fetch;
  const response = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/history?startHistoryId=${encodeURIComponent(startHistoryId)}&historyTypes=messageAdded`,
    { headers: authHeaders(options.accessToken) },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail history did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (response.status === 404) {
    // Gmail expired the cursor's history: signal the caller to re-sync.
    throw new GmailHistoryExpiredError(startHistoryId);
  }
  if (!response.ok) {
    throw new Error(`Gmail history failed (${response.status}).`);
  }
  const list = (await response.json()) as GmailHistoryListResponse;
  const messageIds: string[] = [];
  for (const entry of list.history ?? []) {
    for (const message of entry.messages ?? []) {
      if (!messageIds.includes(message.id)) {
        messageIds.push(message.id);
      }
    }
  }
  return { messageIds, nextHistoryId: list.historyId };
}

/**
 * The backfill's window listing (OD-5 P2): message ids added to the mailbox
 * within the last `days` days, via `users.messages.list` with Gmail's
 * `newer_than` query — the history API cannot express a time window, and
 * the backfill runs before any cursor exists to resume from. Oldest-first
 * is not guaranteed by Gmail, so the caller sorts or dedupes on the ids.
 * Paginated: a 200-message backfill mailbox is the expected scale, and
 * Gmail's default page is far smaller.
 */
export async function listGmailWindow(
  options: GmailApiOptions,
  days: number,
): Promise<string[]> {
  const doFetch = options.fetchImpl ?? fetch;
  const messageIds: string[] = [];
  let pageToken: string | undefined;
  // A bounded page count keeps a pathological mailbox from running the
  // function budget out: 10 pages of 500 is 5 000 messages, far past the
  // 200-message scale the build owner's workspace holds.
  for (let page = 0; page < 10; page += 1) {
    const query = new URLSearchParams({
      q: `newer_than:${days}d`,
      maxResults: '500',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await fetchWithDeadline(
      doFetch,
      `${GMAIL_API_BASE}/messages?${query.toString()}`,
      { headers: authHeaders(options.accessToken) },
      GMAIL_TIMEOUT_MS,
      () => new Error(`Gmail window list did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
    );
    if (!response.ok) {
      throw new Error(`Gmail window list failed (${response.status}).`);
    }
    const page_ = (await response.json()) as GmailMessageListResponse & {
      nextPageToken?: string;
    };
    for (const entry of page_.messages ?? []) {
      if (!messageIds.includes(entry.id)) {
        messageIds.push(entry.id);
      }
    }
    pageToken = page_.nextPageToken;
    if (!pageToken) break;
  }
  return messageIds;
}

/**
 * The mailbox's current history id (`users.getProfile`): what a first sync
 * cycle initializes its cursor to, and what an expired cursor re-initializes
 * to. Not a read of any message — a marker meaning "everything before this
 * id is either already stored or owned by the backfill".
 */
export async function getProfileHistoryId(options: GmailApiOptions): Promise<string> {
  const doFetch = options.fetchImpl ?? fetch;
  const response = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/profile`,
    { headers: authHeaders(options.accessToken) },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail profile did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (!response.ok) {
    throw new Error(`Gmail profile failed (${response.status}).`);
  }
  const profile = (await response.json()) as { historyId?: string };
  if (!profile.historyId) {
    throw new Error('Gmail profile returned no historyId; the sync cannot start.');
  }
  return profile.historyId;
}

/** Raised when Gmail no longer holds history for the stored cursor (a 404). */
export class GmailHistoryExpiredError extends Error {
  constructor(readonly startHistoryId: string) {
    super(`Gmail history before ${startHistoryId} has expired; re-sync from a full list.`);
    this.name = 'GmailHistoryExpiredError';
  }
}

/**
 * One message at `format=full` (OD-5, D5): the body the snippet-only
 * onboarding read does not carry. Still `gmail.readonly` — no scope
 * change. Returns null for a message with no sender (a draft), matching
 * the onboarding read's rule.
 */
export async function fetchGmailMessageFull(
  options: GmailApiOptions,
  id: string,
): Promise<SyncedGmailMessage | null> {
  const doFetch = options.fetchImpl ?? fetch;
  const response = await fetchWithDeadline(
    doFetch,
    `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?format=full`,
    { headers: authHeaders(options.accessToken) },
    GMAIL_TIMEOUT_MS,
    () => new Error(`Gmail message ${id} did not answer within ${GMAIL_TIMEOUT_MS / 1000}s.`),
  );
  if (!response.ok) {
    throw new Error(`Gmail message ${id} failed (${response.status}).`);
  }
  const raw = (await response.json()) as GmailFullMessageResponse;
  const headers = raw.payload?.headers ?? [];
  const header = (name: string) =>
    headers.find((entry) => entry.name.toLowerCase() === name.toLowerCase())?.value ?? '';
  const from = header('From');
  if (!from) return null;
  return {
    id: raw.id,
    threadId: raw.threadId,
    from,
    to: header('To'),
    subject: header('Subject'),
    body: decodeMimeBody(raw.payload),
    receivedAt:
      header('Date') || (raw.internalDate ? new Date(Number(raw.internalDate)).toUTCString() : ''),
  };
}

/** A synced message: the provider ids intake needs, plus the full read. */
export interface SyncedGmailMessage {
  /** Gmail's message id — the intake-identity dedup key (OD-5, C3). */
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  receivedAt: string;
}

/**
 * The text body of a full-format payload: the top-level body when it
 * carries text, else the first text/plain part of a multipart body.
 * Gmail encodes MIME bodies base64 (URL-safe); an undecodable body
 * degrades to empty, the same shape a metadata-only webhook event has.
 */
function decodeMimeBody(payload: GmailFullMessageResponse['payload']): string {
  const direct = payload?.body?.data;
  if (direct) return decodeBase64UrlUtf8(direct);
  const part = payload?.parts?.find((entry) => entry.mimeType === 'text/plain');
  if (part?.body?.data) return decodeBase64UrlUtf8(part.body.data);
  return '';
}

function decodeBase64UrlUtf8(data: string): string {
  return Buffer.from(data, 'base64url').toString('utf8');
}
