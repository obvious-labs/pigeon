/**
 * The Bird Seed builder's flocks domain (Q-6): the flocks, their linked
 * issues, the members, the return flights, the VAT note ledger and the
 * hunch (K-1, K-6, K-7). Split out of seedWorkspace.ts per the audit's
 * oversized-modules table; the section body is the builder's original
 * lines, verbatim, over the shared seed context.
 */
import {
  flock,
  flockHunch,
  flockIssue,
  flockMember,
  flockReturnFlight,
  flockReturnFlightNote,
} from '@/db/schema/flocks';
import { FLOCKS, HUNCH } from './data';
import { at, onDay, ORGANIZATION_ID } from './helpers';
import type { AnyDb } from '@/data-access/types';
import type { SeedContext } from './context';

/** The flock write-out: flocks, issues, members, flights, notes, hunch. */
export async function writeOutFlocks(db: AnyDb, ctx: SeedContext): Promise<void> {
  const { flockMemberRows, flockMemberPlans } = ctx;

  // Flocks, issues, return flights (K-1, K-6, K-7).
  await db.insert(flock).values(
    FLOCKS.map((f) => ({
      id: f.id,
      organizationId: ORGANIZATION_ID,
      title: f.title,
      fingerprint: 'fingerprint' in f ? f.fingerprint : null,
      status: f.status,
      landedAt: f.landedAt ? at(f.landedAt) : null,
      createdAt: at(f.since),
    })),
  );
  await db.insert(flockIssue).values(
    FLOCKS.filter((f) => f.issue !== null).map((f) => ({
      id: `issue-${f.id}`,
      flockId: f.id,
      organizationId: ORGANIZATION_ID,
      repo: f.issue!.repo,
      issueNumber: f.issue!.number,
      issueStatus: f.issue!.status,
      linkedById: 'usr-kwame',
    })),
  );
  await db.insert(flockMember).values(flockMemberRows);
  await db.insert(flockReturnFlight).values(
    FLOCKS.filter((f) => f.returnFlight !== null).map((f) => ({
      id: `rf-${f.id}`,
      flockId: f.id,
      organizationId: ORGANIZATION_ID,
      armed: f.returnFlight!.armed,
      notePreview: f.returnFlight!.notePreview,
      outcome: f.status === 'landed' ? 'flock_landed' : null,
      sentById: f.status === 'landed' ? 'usr-wren' : null,
    })),
  );
  // The VAT flock landed through Return flight: one delivered note per person.
  const vatMembers = flockMemberPlans.filter((p) => p.flockId === 'flock-vat-number');
  await db.insert(flockReturnFlightNote).values(
    vatMembers.map((p) => ({
      id: `rfn-${p.conversationId}`,
      returnFlightId: 'rf-flock-vat-number',
      conversationId: p.conversationId,
      organizationId: ORGANIZATION_ID,
      channel: 'gmail',
      delivered: true,
      createdAt: at('2026-10-29T15:00:00Z'),
    })),
  );
  await db.insert(flockHunch).values({
    id: 'hunch-paste-images',
    organizationId: ORGANIZATION_ID,
    fingerprint: HUNCH.fingerprint,
    sampleSize: HUNCH.sampleSize,
    sampleConversationIds: [...HUNCH.conversationIds],
    flockId: null,
    dismissedAt: null,
    createdAt: onDay('2026-12-08', 9, 5),
  });
}
