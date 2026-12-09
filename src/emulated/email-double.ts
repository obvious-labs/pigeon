import type { EmailConnector, SendEmailRequest, SendEmailResult } from '@/integrations/email/types';
import { AdapterFaultError } from '@/integrations/faults';
import { createFaultGate, type FaultSwitches } from './fault-gate';
import { takeSharedFault } from './shared-faults';

/**
 * The email double: an outbox a test can inspect, recording every send the
 * adapter accepted. The refused fault models Resend declining a send. The
 * shared fault (armed through the dev-only fault route) fails sends across
 * requests, which is how a checker forces the K-11 partial delivery.
 *
 * Every accepted send logs a tagged line: on a venue or CI run this outbox
 * lives only inside the current process and nothing is really delivered, so
 * a cron log that says "reminded" must also show this line — a missing one
 * is the trace a checker follows when an email seems to vanish.
 */

interface SentEmail extends SendEmailRequest {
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
      const shared = takeSharedFault();
      if (shared) {
        throw new AdapterFaultError({
          kind: shared.kind,
          message: shared.message ?? 'the email provider failed',
        });
      }
      const sentAt = new Date().toISOString();
      outbox.push({ ...request, sentAt });
      console.info(
        `[email:emulated] accepted a send with no real delivery: to=${request.to} subject="${request.subject}"`,
      );
      return { ok: true, id: `email-${outbox.length}`, sentAt };
    },
  };
}
