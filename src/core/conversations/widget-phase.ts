/**
 * The widget API's phase rule (W-1): the widget polls for a person's reply
 * only in the person phase, so the phase must say 'person' whenever a
 * person owes the thread a reply — however the handoff happened. The
 * domain's own read (core/conversations/visitor) reports 'person' only for
 * the needs-a-human hole, which is the visitor's own handoff; Ami's own
 * handoffs left the phase 'ami' and the widget never checked again. The
 * rule below widens the phase at the edge, over the states a thread can
 * be in when a person's reply is owed:
 *
 * - Needs a human — the thread sits in the needs-a-human hole (either
 *   side's handoff), or carries the handoffReason mark (W-34);
 * - taken over — a person is assigned, or a person's reply is on the
 *   thread already;
 * - promised a person — Ami answered with the holding line because the
 *   hole's leash is not Send (W-28), or the plan meter holds Ami (W-67).
 *
 * The refinement lives here, at the widget's own edge, because the domain
 * read is the pipeline's file; the route wires the reads, the rule stays
 * pure and pinned by test.
 */
import type { AnyDb } from '@/data-access/types';
import { canAmiWork } from '@/core/billing/conversations';
import type { PlanId } from '@/integrations/billing/types';
import { getOrCreateSubscription } from '@/core/billing/data';
import { getConversation, getPigeonholeById } from '@/core/inbox/data';
import { readVisitorChat, type VisitorChatState } from '@/core/conversations/visitor';

/** The phase the widget polls by: 'person' while a person owes the reply. */
export type WidgetPhase = VisitorChatState['phase'];

/** The facts the phase rule reads, all plain values a route can gather. */
export interface VisitorPhaseInput {
  /** The domain's own phase: 'person' for the needs-a-human hole. */
  handedOff: boolean;
  /** The conversation row's Needs a human mark (W-34), whoever set it. */
  handoffReason: string | null;
  /** A person took the thread (assigned in the inbox). */
  assignedToId: string | null;
  /** A person's reply is already on the thread. */
  personReplied: boolean;
  /** The hole's leash: below Send, Ami holds and promises a person (W-28). */
  holeAutonomy: string | undefined;
  /** The plan meter holds Ami (W-67): every reply is a promise of a person. */
  amiPaused: boolean;
}

/** The phase rule (W-1): person whenever a person owes the thread a reply. */
export function visitorPhase(input: VisitorPhaseInput): WidgetPhase {
  const promised = input.holeAutonomy !== 'send' || input.amiPaused;
  return input.handedOff ||
    input.handoffReason !== null ||
    input.assignedToId !== null ||
    input.personReplied ||
    promised
    ? 'person'
    : 'ami';
}

/**
 * The domain read with the phase rule applied (W-1): everything
 * readVisitorChat answers, with the phase widened to person for every
 * state in which a person's reply is owed. The token gate stays the
 * domain's — a thread the token does not own still throws
 * VisitorChatNotFoundError.
 */
export async function readWidgetChatState(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  visitorToken: string,
): Promise<VisitorChatState> {
  const state = await readVisitorChat(db, organizationId, conversationId, visitorToken);
  const [conversationRow, billingRow] = await Promise.all([
    getConversation(db, organizationId, conversationId),
    getOrCreateSubscription(db, organizationId),
  ]);
  // An unknown conversation (the not-owned path) has no hole to read; the
  // rule then says person, which the route's 404 already speaks for.
  const hole = conversationRow
    ? await getPigeonholeById(db, organizationId, conversationRow.pigeonholeId)
    : null;
  return {
    ...state,
    phase: visitorPhase({
      handedOff: state.phase === 'person',
      handoffReason: conversationRow?.handoffReason ?? null,
      assignedToId: conversationRow?.assignedToId ?? null,
      personReplied: state.messages.some((entry) => entry.role === 'person'),
      holeAutonomy: hole?.autonomy,
      amiPaused: !canAmiWork({
        plan: billingRow.plan as PlanId,
        conversationsUsed: billingRow.conversationsUsed,
      }),
    }),
  };
}
