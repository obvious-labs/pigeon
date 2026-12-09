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

  return {
    switches,
    outbox,
    supportAddress,

    async fetchMessages() {
      await gate();
      return inbox.map((email) => ({ ...email }));
    },

    async sendReply(request: GmailReplyRequest): Promise<SendReplyResult> {
      await gate();
      // A real Gmail send needs the recipient; its absence is a caller bug
      // worth refusing loudly in tests too (W-39).
      if (!request.to) return { ok: false, reason: 'Gmail send needs a recipient.' };
      const thread = inbox.find((email) => email.threadId === request.threadId);
      if (!thread) return { ok: false, reason: `Gmail has no thread ${request.threadId}.` };
      const sentAt = new Date().toISOString();
      outbox.push({
        threadId: request.threadId,
        to: request.to,
        subject: request.subject,
        text: request.text,
        sentAt,
      });
      return { ok: true, sentAt };
    },
  };
}
