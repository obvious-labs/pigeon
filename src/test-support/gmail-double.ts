import type { GmailConnector, IncomingEmail, SendReplyResult } from '@/integrations/gmail/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The Gmail double: a scripted inbox at one support address and an outbox a
 * test can inspect. The refused fault carries the W-31 copy.
 */

export interface SentEmail {
  threadId: string;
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

    async sendReply(threadId: string, text: string): Promise<SendReplyResult> {
      await gate();
      const thread = inbox.find((email) => email.threadId === threadId);
      if (!thread) return { ok: false, reason: `Gmail has no thread ${threadId}.` };
      const sentAt = new Date().toISOString();
      outbox.push({ threadId, text, sentAt });
      return { ok: true, sentAt };
    },
  };
}
