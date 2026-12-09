/**
 * The Bird Seed builder's activity domain (Q-6): the detail overrides the
 * Ami page draws (W-41), the flock-matched line and the team's notes to
 * the makers (W-81). Split out of seedWorkspace.ts per the audit's
 * oversized-modules table; the section bodies are the builder's original
 * lines, verbatim, over the shared seed context.
 */
import { activityLog } from '@/db/schema/inbox';
import { feedbackNote } from '@/db/schema/connectors';
import { FEEDBACK_NOTES } from './data';
import { at, onDay, ORGANIZATION_ID } from './helpers';
import type { AnyDb } from '@/data-access/types';
import type { SeedContext } from './context';

/** The activity write-out: detail overrides, then the matched line. */
export async function writeOutActivity(db: AnyDb, ctx: SeedContext): Promise<void> {
  const { activityRows } = ctx;

  // Activity details the Ami page draws (W-41), over the generic lines above.
  const DETAIL_OVERRIDES: Record<string, string> = {
    'act-cnv-nell-duplicate-charge-drafted': 'Found a duplicate $58.00 charge in Stripe.',
    'act-cnv-oskar-invite-teammate-sent': 'Used the Notion page on seats and invites.',
    'act-cnv-viktor-renewal-terms-handed-off': 'House rule: legal topics go to a human.',
    'act-cnv-naomi-exports-sent': 'Linked the Downloads page and the flock update.',
  };
  for (const row of activityRows) {
    const detail = DETAIL_OVERRIDES[row.id as string];
    if (detail) {
      row.detail = detail;
    }
  }
  // The 10:21 line on Ami's page: a fresh export complaint matched to #212.
  activityRows.push({
    id: 'act-flock-safari-export-member-4-matched',
    organizationId: ORGANIZATION_ID,
    conversationId: 'flock-safari-export-member-4',
    action: 'flock_matched',
    detail: 'Same Safari export failure as 40 earlier messages.',
    actorType: 'ami',
    createdAt: onDay('2026-12-08', 10, 21),
  });

  await db.insert(activityLog).values(activityRows);
}

/** The team's notes to the makers (W-81), exactly the prototype's three. */
export async function writeOutFeedbackNotes(db: AnyDb): Promise<void> {
  // The team's notes to the makers (W-81), exactly the prototype's three.
  await db.insert(feedbackNote).values(
    FEEDBACK_NOTES.map((note, i) => ({
      id: `fb-note-${i + 1}`,
      organizationId: ORGANIZATION_ID,
      authorId: `usr-${note.key}`,
      body: note.body,
      status: note.status,
      createdAt: at(note.at),
    })),
  );
}
