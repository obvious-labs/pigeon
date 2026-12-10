/**
 * Hunches (K-2, K-3, K-5): Ami notices the same problem reaching several
 * people, raises one hunch per fingerprint, and turns a confirmed hunch
 * into a flock in the air. Split out of service.ts per the audit's
 * oversized-modules table; every export keeps its signature.
 */
import {
  addFlockMember,
  createFlock,
  dismissHunch,
  getHunch,
  listConversationCustomers,
  listConversationSubjects,
  listHunches,
  listIncomingMessagesInConversations,
  listIncomingMessagesSince,
  attachHunchToFlock,
  upsertHunch,
} from '@/data-access/flocks';
import type { AnyDb } from '@/data-access/types';
import type { listOpenHunches } from '@/data-access/flocks';
import { isAnonymousChatVisitorEmail } from '@/data-access/customers';
import { listConversationIdentities } from '@/data-access/flocks';
import { isWidgetStarterTap } from '@/core/conversations/widget-starters';
import { fingerprintFromText, fingerprintsMatch, isHunchWorthy } from './fingerprint';
import type { flockHunch } from '@/db/schema';

/**
 * Whether one incoming message is written evidence — a person's own
 * words — rather than a chat widget's suggested starter tapped verbatim
 * (the Dec 10 retest's first rule). The one classifier every hunch
 * decision shares: clustering (what can raise), "Make it a flock" (what
 * can be built), and the banner's render decision (what may show).
 */
function isWrittenEvidence(row: { channel: string; body: string }): boolean {
  return !(row.channel === 'chat' && isWidgetStarterTap(row.body));
}

/**
 * Raise a hunch (K-3): Ami proposes a flock when at least 3 different
 * customers describe the same problem. The threshold is checked before
 * the row is written; a dismissed fingerprint is never raised again
 * (K-2), which upsertHunch's unique index plus the dismissed tombstone
 * enforce.
 */
export async function raiseHunch(
  db: AnyDb,
  input: {
    organizationId: string;
    messageTexts: string[];
    distinctCustomers: number;
    /** The conversations the sample came from; "Make it a flock" joins them. */
    conversationIds?: string[];
  },
): Promise<{ raised: boolean; fingerprint: string; hunchId: string | null }> {
  const fingerprint = fingerprintFromText(input.messageTexts.join(' '));
  if (!isHunchWorthy(input.distinctCustomers) || !fingerprint) {
    return { raised: false, fingerprint, hunchId: null };
  }
  const hunch = await upsertHunch(db, {
    organizationId: input.organizationId,
    fingerprint,
    sampleSize: input.messageTexts.length,
    sampleConversationIds: input.conversationIds,
  });
  return { raised: true, fingerprint, hunchId: hunch.id };
}

/** How long after a message arrives Ami may still count it in a sample (K-3). */
const HUNCH_LOOKBACK_HOURS = 24;

/**
 * The clustering step behind K-3, called from every intake seam after a
 * message is stored: the workspace's incoming messages of the last day
 * are grouped by fingerprint, each group counts distinct customers, and
 * a group at the threshold raises (or refreshes) one hunch. A dismissed
 * fingerprint never raises again. A failure here never fails the intake.
 */
export async function clusterHunches(
  db: AnyDb,
  input: { organizationId: string },
): Promise<{ raised: boolean; fingerprints: string[] }> {
  const since = new Date(Date.now() - HUNCH_LOOKBACK_HOURS * 3_600_000);
  const rows = await listIncomingMessagesSince(db, input.organizationId, since);
  const groups = new Map<string, { customers: Set<string>; conversationIds: string[] }>();
  for (const row of rows) {
    // A suggested-starter tap is not a customer-written message (the
    // retest's first rule): it adds no evidence to any group, so taps
    // neither raise a hunch nor pad one's sample. Only a chat message
    // can be a tap — the starters are the widget's own words — so the
    // same sentence typed into an email still counts as written.
    if (!isWrittenEvidence(row)) {
      continue;
    }
    const fingerprint = fingerprintFromText(row.body);
    if (!fingerprint) {
      continue;
    }
    let group = groups.get(fingerprint);
    if (!group) {
      group = { customers: new Set(), conversationIds: [] };
      groups.set(fingerprint, group);
    }
    group.customers.add(row.customerId);
    if (!group.conversationIds.includes(row.conversationId)) {
      group.conversationIds.push(row.conversationId);
    }
  }
  const existing = await listHunches(db, input.organizationId);
  // Every group is examined: an early return here meant that once one
  // fingerprint had raised a hunch, no later group could ever reach its
  // own threshold (the seeded hunch upserted and returned on every
  // intake), so the workspace never learned about a second problem.
  const raised: string[] = [];
  for (const [fingerprint, group] of groups) {
    if (!isHunchWorthy(group.customers.size)) {
      continue;
    }
    // A dismissed fingerprint is never raised again (K-2's tombstone).
    if (existing.some((hunch) => hunch.fingerprint === fingerprint && hunch.dismissedAt)) {
      continue;
    }
    const hunch = await upsertHunch(db, {
      organizationId: input.organizationId,
      fingerprint,
      sampleSize: group.customers.size,
      sampleConversationIds: group.conversationIds,
      customerCount: group.customers.size,
    });
    raised.push(hunch.fingerprint);
  }
  return { raised: raised.length > 0, fingerprints: raised };
}

/**
 * Whether every identity behind a hunch's sample is known and connected —
 * email, Slack or a signed-in customer, not an anonymous chat visitor's
 * marker row. This is the retest's second rule's fact, not its words: the
 * banner's line picks the word from it (hunchBannerLine), and an empty
 * sample counts as anonymous, the neutral word's side.
 */
export async function hunchSampleIsAllKnownIdentities(
  db: AnyDb,
  organizationId: string,
  conversationIds: string[],
): Promise<boolean> {
  const identities = await listConversationIdentities(db, organizationId, conversationIds);
  return (
    identities.length > 0 &&
    identities.every((row) => !isAnonymousChatVisitorEmail(row.customerEmail))
  );
}

/** "Not related" (K-2): the hunch is dismissed and never raised again. */
export async function dismissHunchForever(
  db: AnyDb,
  input: { organizationId: string; hunchId: string },
): Promise<{ ok: boolean; sampleSize: number }> {
  const dismissed = await dismissHunch(db, input);
  if (!dismissed) {
    return { ok: false, sampleSize: 0 };
  }
  return { ok: true, sampleSize: dismissed.sampleSize };
}

/**
 * "Make it a flock" (K-2): the hunch's sample messages become a flock in
 * the air, the hunch is marked as made, and the members join once per
 * person. The title comes from the sample conversations' shared subject,
 * so the banner needs to pass nothing but the hunch's id.
 */
export async function makeFlockFromHunch(
  db: AnyDb,
  input: {
    organizationId: string;
    hunchId: string;
  },
): Promise<
  | { ok: true; flockId: string; title: string; people: number }
  | { ok: false; reason: 'not_found' | 'starter_taps_only' }
> {
  const hunch = await getHunch(db, input.organizationId, input.hunchId);
  if (!hunch) {
    return { ok: false, reason: 'not_found' };
  }
  const sampleIds = hunch.sampleConversationIds ?? [];
  const sampleMessages = await listIncomingMessagesInConversations(
    db,
    input.organizationId,
    sampleIds,
  );
  // The evidence re-check (the Dec 10 retest's third rule): a hunch raised
  // before the clustering excluded starter taps, or sampled by any other
  // seam, is judged again here, on what its sample actually says. A
  // conversation counts only if some incoming message in it is written —
  // not a chat message that is the starter's exact words. What the code
  // can distinguish is per conversation, so a hunch that mixes real
  // evidence with tap-only conversations keeps the written ones and drops
  // the rest; the flock is built from the written evidence alone.
  const writtenMessages = sampleMessages.filter(isWrittenEvidence);
  const writtenConversationIds = new Set(writtenMessages.map((row) => row.conversationId));
  const conversationIds = sampleIds.filter((id) => writtenConversationIds.has(id));
  if (conversationIds.length === 0) {
    return { ok: false, reason: 'starter_taps_only' };
  }
  const subjects = await listConversationSubjects(db, input.organizationId, conversationIds);
  // The sample's first subject is the problem's name (K-2's banner line).
  const title = subjects[0] ?? 'A problem Ami spotted';
  // The hunch's fingerprint rides on the flock (K-5): later messages that
  // match it auto-join, once per person.
  // K-5: the sample can hold several conversations from one customer;
  // the first conversation of each person joins, the rest are skipped.
  const rows = await listConversationCustomers(db, input.organizationId, conversationIds);
  const seenCustomers = new Set<string>();
  // The flock, its founding members and the hunch's attachment commit
  // together: a flock pointing at no hunch (or the reverse) is a half
  // build nobody can join or dismiss.
  const created = await db.transaction(async (tx) => {
    const flock = await createFlock(tx, {
      organizationId: input.organizationId,
      title,
      fingerprint: hunch.fingerprint,
    });
    for (const row of rows) {
      if (seenCustomers.has(row.customerId)) {
        continue;
      }
      seenCustomers.add(row.customerId);
      await addFlockMember(tx, {
        organizationId: input.organizationId,
        flockId: flock.id,
        conversationId: row.id,
      });
    }
    await attachHunchToFlock(tx, {
      organizationId: input.organizationId,
      hunchId: input.hunchId,
      flockId: flock.id,
    });
    return flock;
  });
  return { ok: true, flockId: created.id, title, people: seenCustomers.size };
}

/**
 * The hunch banner's rendering decision (design sweep F-1): a hunch
 * supported only by starter taps never renders the banner at all. The
 * server-side refusal in makeFlockFromHunch stays as the backstop for a
 * hunch sampled by some other seam, but the refusal is never a UI state —
 * the visitor never sees a banner to click. The page hands in its open
 * hunches, newest first; the first one whose sample still holds written
 * evidence for its own fingerprint is the banner's hunch, so a tap-only
 * hunch is skipped and an older real hunch still surfaces in turn.
 *
 * The evidence test is the hunch's own words, not any written message in
 * the sampled conversations (the Dec 10 retest of #257): a conversation
 * enters a sample through its tap and may later accumulate unrelated
 * written chat — those later words must not vouch for a hunch they
 * were never about. A hunch with no sample conversations counts as
 * tap-only: nothing written, nothing to show.
 */
export async function firstRenderableHunch(
  db: AnyDb,
  input: { organizationId: string },
  hunches: Awaited<ReturnType<typeof listOpenHunches>>,
): Promise<Awaited<ReturnType<typeof listOpenHunches>>[number] | null> {
  for (const hunch of hunches) {
    if (await hunchHasWrittenEvidenceForFingerprint(db, input.organizationId, hunch)) {
      return hunch;
    }
  }
  return null;
}

/**
 * Whether a hunch's sample still holds at least one written message that
 * matches the hunch's fingerprint — evidence for THIS problem, not merely
 * words that happen to share a conversation with the sample. The render
 * decision above and the production sweep (scripts/db) share it, so read
 * and cleanup can never disagree about what a tap-only hunch is.
 *
 * A fingerprint is a set of content words; the stored row's separators
 * are normalized (dash-joined legacy rows like "paste-images-invoices"
 * are the same word set as "images invoices paste") so a legacy row's
 * own written evidence still vouches for it.
 */
export async function hunchHasWrittenEvidenceForFingerprint(
  db: AnyDb,
  organizationId: string,
  hunch: Pick<typeof flockHunch.$inferSelect, 'fingerprint' | 'sampleConversationIds'>,
): Promise<boolean> {
  const sampleMessages = await listIncomingMessagesInConversations(
    db,
    organizationId,
    hunch.sampleConversationIds ?? [],
  );
  const storedFingerprint = hunch.fingerprint.replace(/-/g, ' ');
  return sampleMessages.some(
    (row) =>
      isWrittenEvidence(row) && fingerprintsMatch(storedFingerprint, fingerprintFromText(row.body)),
  );
}
