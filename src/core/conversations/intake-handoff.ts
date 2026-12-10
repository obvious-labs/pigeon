/**
 * The intake handoff (W-29, audit A-3): when a customer message is about
 * prices, contracts or legal matters, the conversation moves to Needs a
 * human with a handoff reason — deterministically, in code, before the
 * model is ever asked. The gateway prompts quote the same rule
 * (HANDOFF_RULE_WORDS); this guard is what makes the outcome certain
 * regardless of what the model does.
 */
import type { AnyDb } from '@/data-access/types';
import {
  getPigeonholeByNameKey,
  moveConversationState,
  recordActivity,
  upsertHandoffNote,
} from '@/data-access/inbox';
import { HANDOFF_RULE_WORDS, handoffReasonFor, type HandoffReason } from '@/core/shared/handoff';
import type { pigeonhole } from '@/db/schema';

export type IntakeHandoff =
  { handedOff: false } | { handedOff: true; reason: HandoffReason; pigeonholeId: string };

/**
 * The Needs a human hole's name key in both spellings the product produces:
 * setup writes the built-in keys verbatim (`needs_a_human`), the seed
 * demo workspace writes them dash-shaped (`needs-a-human`). A workspace
 * built either way hands off to the same hole.
 */
export const HANDOFF_HOLE_NAME_KEYS: readonly string[] = ['needs-a-human', 'needs_a_human'];

export async function findNeedsHumanHole(
  db: AnyDb,
  organizationId: string,
): Promise<typeof pigeonhole.$inferSelect | undefined> {
  for (const nameKey of HANDOFF_HOLE_NAME_KEYS) {
    const hole = await getPigeonholeByNameKey(db, organizationId, nameKey);
    if (hole) {
      return hole;
    }
  }
  return undefined;
}

/**
 * Run the guard over a just-stored conversation and move it to a person
 * when the rule binds. Returns what happened so the caller can log or
 * test it. A workspace without a Needs a human hole cannot hand off —
 * the guard reports that honestly instead of guessing a destination.
 */
export async function enforceIntakeHandoff(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    subject: string;
    latestIncomingBody?: string | null;
  },
): Promise<IntakeHandoff> {
  const reason = handoffReasonFor({
    subject: input.subject,
    latestIncomingBody: input.latestIncomingBody,
  });
  if (!reason) {
    return { handedOff: false };
  }
  const hole = await findNeedsHumanHole(db, input.organizationId);
  if (!hole) {
    console.warn(
      `intake handoff: no needs-a-human pigeonhole in workspace ${input.organizationId}; ` +
        `conversation ${input.conversationId} stays put (reason: ${reason}).`,
    );
    return { handedOff: false };
  }
  await moveConversationState(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    pigeonholeId: hole.id,
    status: 'needs_you',
    handoffReason: reason,
  });
  // CK-4: the step-back writes its note, so "handed to a human, with
  // notes" counts real handoffs — the seed's rows no longer stand alone.
  await upsertHandoffNote(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    theRule: HANDOFF_RULE_WORDS,
    theFacts: [input.subject, input.latestIncomingBody ?? null]
      .filter((part) => part !== null && part.trim() !== '')
      .join(' — ')
      .slice(0, 2000),
  });
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    action: 'handed_off',
    actorType: 'ami',
    detail: `Moved to ${hole.name}: prices, contracts and legal matters go to a person.`,
  });
  return { handedOff: true, reason, pigeonholeId: hole.id };
}
