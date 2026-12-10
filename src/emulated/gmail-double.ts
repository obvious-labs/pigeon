import type {
  GmailConnector,
  GmailReplyRequest,
  IncomingEmail,
  SendReplyResult,
} from '@/integrations/gmail/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The Gmail double: a scripted inbox at one support address and an outbox a
 * test can inspect. The refused fault carries the W-31 copy.
 */

export interface SentEmail {
  threadId: string;
  to: string;
  subject: string;
  text: string;
  sentAt: string;
}

export interface GmailDoubleConfig {
  supportAddress?: string;
  inbox?: IncomingEmail[];
}

export interface GmailDouble extends GmailConnector {
  readonly switches: FaultSwitches;
  /** Everything sendReply accepted, oldest first. */
  readonly outbox: readonly SentEmail[];
  readonly supportAddress: string;
  /**
   * The sync surface (OD-5): deliver a new inbound mail as Gmail would —
   * into the inbox, with a history entry — then read history and full
   * messages the way the sync engine does. Tests drive time by calling
   * deliverInbound, not by sleeping out a poll.
   */
  deliverInbound(email: IncomingEmail & { id?: string }): { id: string; historyId: string };
  /** The sync's history read: message ids added after a cursor. */
  historyList(startHistoryId: string): { messageIds: string[]; nextHistoryId: string };
  /** The sync's full-body read for one message id. */
  messageFull(id: string): IncomingEmail & { id: string };
}

const DEFAULT_SUPPORT_ADDRESS = 'support@birdseed.example';

function defaultInbox(supportAddress: string): IncomingEmail[] {
  return [
    {
      threadId: 'thread-dark-mode',
      from: 'nell@acme.example',
      to: supportAddress,
      subject: 'Dark mode, please',
      body: 'Any chance of a dark theme? My eyes are tired.',
      receivedAt: '2026-12-08T09:00:00.000Z',
    },
    // The seeded Needs-a-human arrivals (W-39): replies to them go through
    // this scripted inbox on the emulated path.
    {
      threadId: 'thread-renewal-terms',
      from: 'viktor.elmgren@tidewater.example',
      to: supportAddress,
      subject: 'Changing our renewal terms',
      body: 'Who should I speak to about a two-year term and a data storage clause?',
      receivedAt: '2026-12-08T10:05:00.000Z',
    },
    {
      threadId: 'thread-data-deletion',
      from: 'paola@benedetti.example',
      to: supportAddress,
      subject: 'Second time asking about data deletion',
      body: 'This is the second time I am asking about deleting our data.',
      receivedAt: '2026-12-08T09:22:00.000Z',
    },
    {
      threadId: 'thread-security-questionnaire',
      from: 'emeka@nwosu.example',
      to: supportAddress,
      subject: 'Can you fill in our security questionnaire?',
      body: 'Our procurement team needs a completed security questionnaire.',
      receivedAt: '2026-12-07T13:10:00.000Z',
    },
  ];
}

export function createGmailDouble(config: GmailDoubleConfig = {}): GmailDouble {
  const supportAddress = config.supportAddress ?? DEFAULT_SUPPORT_ADDRESS;
  const inbox: IncomingEmail[] = config.inbox ?? defaultInbox(supportAddress);
  const outbox: SentEmail[] = [];
  const { gate, switches } = createFaultGate('Gmail');
  // The sync's history ledger (OD-5): one entry per delivered mail, the
  // way Gmail's history records every messageAdded. Monotonic ids; the
  // cursor a test stores is one of these, and the entry carries the mail
  // itself so the full-body read answers what was delivered.
  const history: { id: string; historyId: string; email: IncomingEmail }[] = [];
  let nextHistoryNumber = 1;
  let nextMessageNumber = 1;

  return {
    switches,
    outbox,
    supportAddress,

    deliverInbound(email) {
      const id = email.id ?? `msg-${nextMessageNumber}`;
      nextMessageNumber += 1;
      inbox.push({ ...email });
      const historyId = String(nextHistoryNumber);
      nextHistoryNumber += 1;
      history.push({ id, historyId, email: { ...email } });
      return { id, historyId };
    },

    historyList(startHistoryId) {
      const cursor = Number(startHistoryId);
      const messageIds = history
        .filter((entry) => Number(entry.historyId) > cursor)
        .map((entry) => entry.id);
      return { messageIds, nextHistoryId: String(nextHistoryNumber - 1) };
    },

    messageFull(id) {
      const entry = history.find((candidate) => candidate.id === id);
      if (!entry) throw new Error(`Gmail double holds no message ${id}.`);
      return { ...entry.email, id };
    },

    async fetchMessages() {
      await gate();
      return inbox.map((email) => ({ ...email }));
    },

    async sendReply(request: GmailReplyRequest): Promise<SendReplyResult> {
      await gate();
      // A real Gmail send needs the recipient; its absence is a caller bug
      // worth refusing loudly in tests too (W-39).
      if (!request.to) return { ok: false, reason: 'Gmail send needs a recipient.' };
      // A threadless send is legitimate (E-1, E-2): a note to a person with
      // no Gmail thread on file goes out as a new message from the same
      // mailbox. A threadId that names no known inbox thread is still a
      // caller bug — a reply must reply.
      if (request.threadId && !inbox.some((email) => email.threadId === request.threadId)) {
        return { ok: false, reason: `Gmail has no thread ${request.threadId}.` };
      }
      const sentAt = new Date().toISOString();
      outbox.push({
        threadId: request.threadId ?? '',
        to: request.to,
        subject: request.subject,
        text: request.text,
        sentAt,
      });
      return { ok: true, sentAt };
    },
  };
}
