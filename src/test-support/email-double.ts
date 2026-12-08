import type { EmailConnector, SendEmailRequest, SendEmailResult } from '@/integrations/email/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The email double: an outbox a test can inspect, recording every send the
 * adapter accepted. The refused fault models Resend declining a send.
 */

export interface SentEmail extends SendEmailRequest {
  sentAt: string;
}

export interface EmailDouble extends EmailConnector {
  readonly switches: FaultSwitches;
  /** Everything send accepted, oldest first. */
  readonly outbox: readonly SentEmail[];
}

export function createEmailDouble(): EmailDouble {
  const outbox: SentEmail[] = [];
  const { gate, switches } = createFaultGate('Email');

  return {
    switches,
    outbox,

    async send(request: SendEmailRequest): Promise<SendEmailResult> {
      await gate();
      const sentAt = new Date().toISOString();
      outbox.push({ ...request, sentAt });
      return { ok: true, id: `email-${outbox.length}`, sentAt };
    },
  };
}
