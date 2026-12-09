/**
 * The arrival seam (W-44, W-45, W-46): when a customer message lands, Ami
 * works on it — with the workspace's CURRENT rules, descriptions and
 * autonomy, because the model is built here, per arrival, from the rows as
 * they stand. Nothing is cached at enqueue time: a rule saved a second ago
 * governs the message that arrives a second later.
 *
 * Intake never fails because Ami did: a model fault is logged and the
 * message stays filed (the catch-up cron re-runs it, W-33).
 */
import type { AnyDb } from '@/data-access/types';
import type { AmiModel } from '@/integrations/ami/types';
import { answerConversation } from './answer';
import { amiModelForWorkspace } from './connectors';

export type ArrivalAnswer =
  | { ok: true; outcome: 'sorted' | 'drafted' | 'sent_alone' | 'no_draft' | 'skipped' | 'paused' }
  | { ok: false; reason: 'model_down' | 'missing' }
  | null;

/**
 * Run the answer pipeline over a just-arrived message. Returns null when
 * Ami could not even start (no model in this mode) — intake still succeeds.
 * Tests inject the model double; production builds the workspace's model
 * from the rows as they stand.
 */
export async function answerOnArrival(
  db: AnyDb,
  input: { organizationId: string; conversationId: string },
  model?: AmiModel,
): Promise<ArrivalAnswer> {
  try {
    const ami = model ?? (await amiModelForWorkspace(db, input.organizationId));
    return await answerConversation(db, ami, input);
  } catch (error) {
    // Building the model (credentials, holes) failed: the message stays
    // filed and unsorted for the catch-up cron. Reported, not swallowed.
    console.warn(`ami arrival: model unavailable for ${input.conversationId}`, error);
    return null;
  }
}
