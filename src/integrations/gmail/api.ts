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
  request: { to: string; subject: string; threadId: string; text: string },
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
      body: JSON.stringify({ raw: base64Url(raw), threadId: request.threadId }),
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
    async sendReply() {
      // The GmailConnector surface carries only thread and text; the recipient
      // and subject of a real reply come from the conversation (T4). Nothing
      // in setup sends, so a setup-time send is a caller bug, said loudly.
      throw new Error(
        'Real Gmail sends need the reply recipient and subject; they arrive with the Ami answers track (T4).',
      );
    },
  };
}
