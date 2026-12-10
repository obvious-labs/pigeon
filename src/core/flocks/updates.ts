/**
 * The flock-wide update (K-12): one message from the sender's name, sent
 * once per person on the channel they wrote on and in their own thread.
 * Split out of service.ts per the audit's oversized-modules table; the
 * export keeps its signature.
 */
import { randomUUID } from 'node:crypto';

import {
  ensureReturnFlight,
  getFlock,
  listFlockMembers,
  recordFlockUpdate,
  recordReturnFlightEvent,
  recordReturnFlightNote,
} from '@/data-access/flocks';
import { findSlackThreadForConversation } from '@/data-access/slack-intake';
import { addMessage } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import { deliverNote } from './landings';
import type { FlockDeliveryProvider } from './landings';

/**
 * The flock-wide update (K-12): one message, sent once per person, from
 * the sender's name, on the channel they wrote on and in their own
 * thread. A delivered update is also written into the customer's own
 * conversation as an outgoing message, so the thread they see carries
 * it; a failed delivery writes no message row. The per-person dedupe is
 * the note table's unique index.
 */
export async function sendFlockUpdate(
  db: AnyDb,
  connectors: FlockDeliveryProvider,
  input: {
    organizationId: string;
    flockId: string;
    senderId: string;
    senderName: string;
    body: string;
  },
): Promise<{ ok: true; sent: number; failed: number } | { ok: false; reason: 'not_found' }> {
  const currentFlock = await getFlock(db, input.organizationId, input.flockId);
  if (!currentFlock) {
    return { ok: false, reason: 'not_found' };
  }
  const flight = await ensureReturnFlight(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
  });
  const members = await listFlockMembers(db, input.organizationId, input.flockId);
  let sent = 0;
  let failed = 0;
  for (const member of members) {
    const firstName = member.customerName.split(' ')[0] ?? member.customerName;
    // The prototype's preview body: "Hi Nell, the fix for Safari exports
    // is in review now." The sender is named in the subject, not the body.
    const body = `Hi ${firstName}, ${input.body}`;
    const slackRoute =
      member.channel === 'slack'
        ? await findSlackThreadForConversation(db, input.organizationId, member.conversationId)
        : undefined;
    const delivery = await deliverNote(connectors, {
      db,
      organizationId: input.organizationId,
      conversationId: member.conversationId,
      channel: member.channel,
      customerEmail: member.customerEmail,
      slackThreadId: slackRoute?.threadId ?? null,
      slackChannelId: slackRoute?.channelId ?? null,
      subject: `Update about ${currentFlock.title}`,
      body,
    });
    if (delivery.delivered) {
      sent += 1;
      // The update lands in the customer's own thread (K-12): the same
      // words the connector delivered, attributed to the sender. A person
      // whose note failed sees nothing they never got.
      await addMessage(db, {
        id: randomUUID(),
        conversationId: member.conversationId,
        organizationId: input.organizationId,
        direction: 'outgoing',
        channel: member.channel ?? 'gmail',
        body,
        sentByType: 'user',
        sentByUserId: input.senderId,
      });
    } else {
      failed += 1;
    }
    await recordReturnFlightNote(db, {
      organizationId: input.organizationId,
      returnFlightId: flight.id,
      conversationId: member.conversationId,
      channel: member.channel ?? 'gmail',
      delivered: delivery.delivered,
      failureReason: delivery.reason,
    });
  }
  // The card quotes the words and names the sender (K-12): the update is
  // kept on the flight, beside the per-person ledger.
  await recordFlockUpdate(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
    body: input.body,
    sentById: input.senderId,
    sentByName: input.senderName,
    toldCount: sent,
    failedCount: failed,
  });
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: 'update_sent',
    detail: `Update sent to ${members.length} people.`,
    actorUserId: input.senderId,
  });
  return { ok: true, sent, failed };
}
