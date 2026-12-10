/**
 * Shared view helpers for the tune-ami screens (T6): the words each
 * activity-log action draws and the time format the prototype shows.
 * Pure functions so the screens stay presentational and the tests pin
 * the copy (Q-5).
 */

import type { ActivityRow } from '@/core/ami/data';
import { displayCustomerName } from '@/core/conversations/format';
import { runtimeTimeZone, zoneDaysBetween, zonedParts } from '@/core/shared/dates';
import { firstName } from '@/core/ami/settings';

/**
 * A settings edit's headline: the detail's first sentence, its trailing
 * period dropped (headlines are not sentences). The stored detail is the
 * domain's own words for what was edited — "Pigeonhole Billing edited.",
 * "Autonomy for Billing set to Send.", "Ami paused." — so the headline
 * says the same thing the evidence line says (Q-10), instead of the old
 * misdescribed "Edited a reply" (the T6 re-walk's second copy defect).
 */
export function settingsEditHeadline(detail: string | null): string | null {
  const firstSentence = detail?.match(/^.*?\.(?=\s|$)/)?.[0];
  return firstSentence ? firstSentence.replace(/\.$/, '') : null;
}

/**
 * The log split by who acted (CK-4): Ami's steps belong under "What Ami
 * did this morning"; a person's own Snooze, Done or Reopen must not read
 * as Ami's work. Pure, so the split is testable without a render.
 */
export function splitActivityRows(rows: ActivityRow[]): {
  ami: ActivityRow[];
  team: ActivityRow[];
} {
  const ami = rows.filter((row) => row.entry.actorType === 'ami');
  const team = rows.filter((row) => row.entry.actorType !== 'ami');
  return { ami, team };
}

/**
 * Whether the rule form's "Rule added" note still applies (CK-10): the
 * note is derived from the rules list — it shows only while the list is
 * exactly one rule longer than when the add was made. A removal shrinks
 * the list, so a stale note cannot outlive the act it described, no
 * matter which handler ran. Pure, so the decision is testable without a
 * DOM.
 */
export function showRuleAddedNote(addedBeforeCount: number | null, rulesCount: number): boolean {
  return addedBeforeCount !== null && rulesCount === addedBeforeCount + 1;
}

/** The chip words and tone one activity action draws (W-41's log). */
export interface ActivityChip {
  words: string;
  tone: 'neutral' | 'violet' | 'green' | 'solid';
}

export function activityChip(
  action: string,
  actorType: string,
  holeOwnerName?: string | null,
  draftApprovedByName?: string | null,
): ActivityChip {
  if (action === 'drafted') return { words: 'Waiting for approval', tone: 'violet' };
  if (action === 'sent') {
    if (actorType === 'ami') {
      // AL-5: a send a person approved names the approval, never "Sent
      // alone" — the approver rides the row through the draft's
      // approvedById; a send Ami truly made alone keeps its own words.
      return draftApprovedByName
        ? { words: `Sent after ${firstName(draftApprovedByName)} approved`, tone: 'green' }
        : { words: 'Sent alone', tone: 'green' };
    }
    return { words: 'Sent', tone: 'green' };
  }
  if (action === 'approved') return { words: 'Approved', tone: 'green' };
  if (action === 'handed_off') {
    // The prototype names the person the handoff went to (row 7):
    // "Handed to Wren", from the hole's owner.
    return {
      words: holeOwnerName ? `Handed to ${firstName(holeOwnerName)}` : 'Handed off',
      tone: 'solid',
    };
  }
  if (action === 'flock_matched') return { words: 'Added to a flock', tone: 'neutral' };
  if (action === 'refunded') return { words: 'Refunded', tone: 'green' };
  if (action === 'undone') return { words: 'Undone', tone: 'neutral' };
  if (action === 'moved') return { words: 'Moved', tone: 'neutral' };
  if (action === 'snoozed') return { words: 'Snoozed', tone: 'neutral' };
  if (action === 'done') return { words: 'Completed', tone: 'neutral' };
  if (action === 'reopened') return { words: 'Reopened', tone: 'neutral' };
  // woc_er6: when Ami skips a message (house rules, the leash, a paused
  // workspace), the log notes it rather than staying silent: the writer
  // files one skipped line whose stored detail carries the why.
  if (action === 'skipped') return { words: 'Skipped', tone: 'neutral' };
  return { words: 'Sorted', tone: 'neutral' };
}

/**
 * The log line's headline: a verb-first summary, as the prototype writes
 * them ("Answered \"How do I invite a teammate?\"", "Drafted a refund
 * reply for Nell Abara", "Passed a contract question to a person") —
 * never the lowercase fragments the first build drew (fidelity row 7).
 * A person's action names who acted (W-42) — "Approved \"...\" by Wren" —
 * while Ami's own entries already carry its name. The entry's stored
 * detail is the evidence line (activityEvidence), not the headline.
 */
export function activityHeadline(row: {
  entry: ActivityRow['entry'];
  actorName: string | null;
  subject: string | null;
  customerName: string | null;
  pigeonholeName: string | null;
  draftRefundCents?: number | null;
  assigneeName?: string | null;
}): string {
  const headline = headlineFromAction(row);
  if (row.entry.actorType !== 'ami' && row.actorName) {
    return `${headline} by ${firstName(row.actorName)}`;
  }
  return headline;
}

/** The verb-first summary for one action, before actor attribution. */
function headlineFromAction(row: {
  entry: ActivityRow['entry'];
  subject: string | null;
  customerName: string | null;
  pigeonholeName: string | null;
  draftRefundCents?: number | null;
  assigneeName?: string | null;
}): string {
  const subject = row.subject ? `"${row.subject}"` : null;
  const who = row.customerName ? displayCustomerName(row.customerName) : null;
  switch (row.entry.action) {
    case 'sent':
      // Ami's shooed sends read as the sweep they are; a person's send is
      // still an answer.
      if (row.entry.actorType === 'ami' && row.pigeonholeName === 'Shooed') {
        return subject ? `Shooed ${subject}` : 'Shooed a cold pitch';
      }
      return subject ? `Answered ${subject}` : `Answered ${who ?? 'a customer'}`;
    case 'drafted':
      // The prototype says "a refund reply" when the draft carries one.
      return `Drafted a ${row.draftRefundCents != null ? 'refund ' : ''}reply for ${who ?? 'a customer'}`;
    case 'handed_off':
      return `Passed ${subject ?? 'a conversation'} to a person`;
    case 'flock_matched':
      return `Matched ${subject ?? 'a message'} to a flock`;
    case 'sorted':
      return `Sorted ${subject ?? 'a message'} into ${row.pigeonholeName ?? 'a pigeonhole'}`;
    case 'approved':
      return `Approved ${subject ?? 'a reply'}`;
    case 'refunded':
      return `Refunded ${who ?? 'the customer'}`;
    case 'moved':
      return `Moved ${subject ?? 'a conversation'} to ${row.pigeonholeName ?? 'another pigeonhole'}`;
    case 'snoozed':
      return `Snoozed ${subject ?? 'a conversation'}`;
    case 'done':
      return `Completed ${subject ?? 'a conversation'}`;
    case 'reopened':
      return `Reopened ${subject ?? 'a conversation'}`;
    case 'undone':
      return `Undid ${subject ?? 'the last step'}`;
    case 'skipped':
      // woc_er6: the skip is a log line, not a silence; the why rides in
      // the stored detail (the evidence line), not the headline.
      return `Skipped ${subject ?? 'a message'}`;
    case 'edited': {
      // A workspace-level edit (pigeonhole, rules, pause, rename) has no
      // conversation: its headline is the domain's own words for what was
      // edited, not "a reply". A draft-body edit keeps the subject form —
      // it names the conversation whose reply changed.
      if (!row.subject) {
        return settingsEditHeadline(row.entry.detail) ?? 'Edited a workspace setting';
      }
      return `Edited ${subject ?? 'a reply'}`;
    }
    case 'assigned':
      // The assignee is the person the conversation went to (the T6
      // re-walk: the line named the customer instead — "to Slack user"
      // whenever the customer's stored name was a raw Slack id). The
      // first-name form matches the header chip and the handoff chip.
      return `Assigned ${subject ?? 'a conversation'} to ${
        row.assigneeName ? firstName(row.assigneeName) : 'a teammate'
      }`;
    case 'looped_in':
      // The Dec 10 dogfood walk (defect 4b): the headline's default let the raw verb
      // through ("looped_in by Wren"). The row says what happened in the
      // log's verb-first pattern — the loop-in act's own words, with the
      // person rows' actor attribution.
      return `Looped in ${subject ?? 'a conversation'}`;
    default:
      return row.entry.action;
  }
}

/**
 * The log line's evidence line: the entry's stored detail, with the
 * seed's "95 percent sure" drawn as the prototype's "95% sure". A shooed
 * send without a stored detail draws the prototype's honest fallback.
 */
export function activityEvidence(row: {
  entry: ActivityRow['entry'];
  pigeonholeName: string | null;
}): string | null {
  if (row.entry.detail) {
    return row.entry.detail.replace(/(\d+) percent sure/g, '$1% sure');
  }
  if (
    row.entry.action === 'sent' &&
    row.entry.actorType === 'ami' &&
    row.pigeonholeName === 'Shooed'
  ) {
    return 'None of them reached the inbox.';
  }
  return null;
}

/** The log line's second line: the conversation the entry is about. */
export function activityContext(row: {
  subject: string | null;
  customerName: string | null;
  pigeonholeName: string | null;
}): string | null {
  const parts: string[] = [];
  if (row.customerName) parts.push(displayCustomerName(row.customerName));
  if (row.pigeonholeName) parts.push(row.pigeonholeName);
  if (row.subject) parts.push(`"${row.subject}"`);
  return parts.length === 0 ? null : parts.join(' · ');
}

/**
 * The log row's clock: `10:42 AM`, read in the workspace's zone — the
 * server runtime's on self-hosted deployments (U-16, the pattern PR #238
 * shipped for Flocks) — so an 11:19 PM Eastern evening never renders as
 * "4:19 AM" on the log (TZ-1). Pure in `timeZone`, which is required — a
 * clock that silently falls back to a runtime zone is the #302 defect
 * class. Exported because the Ami screen's client leaves
 * re-run it in the browser's own zone after mount (todo_A5kNVApy).
 */
export function activityTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(at);
}

/**
 * The header's on-duty line (TZ-1): the clock and the day word follow the
 * workspace's zone and the real release moment (the org's setupFinishedAt,
 * the leash's release), so a 11:19 PM Eastern page never claims the
 * prototype's hardcoded "6:00 AM this morning". Same zone-day keeps the
 * prototype's shape ("this morning" only when the zone's own calendar
 * says morning); the day before says "yesterday"; older days say the
 * date. The words stay pure in `timeZone` so the tests pin them.
 */
export function onDutyLine(
  dutySince: Date,
  now: Date,
  timeZone: string = runtimeTimeZone(),
): string {
  const clock = activityTime(dutySince, timeZone);
  const daysBetween = zoneDaysBetween(dutySince, now, timeZone);
  const dayWord =
    daysBetween === 0
      ? zonedParts(dutySince, timeZone).hour < 12
        ? 'this morning'
        : 'today'
      : daysBetween === 1
        ? 'yesterday'
        : `on ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(dutySince)}`;
  return `Your agent. On duty since ${clock} ${dayWord}, and not complaining.`;
}

/** The header's no-clock line (W-43): before setup releases Ami. */
const AMI_NO_CLOCK_LINE = 'Your agent. On duty now, and not complaining.';

/**
 * The header's status-line words in one zone (todo_A5kNVApy): the paused
 * stamp or the on-duty line. Pure in `zone` and shared by the server page
 * (which draws the hydration-safe start) and the client leaf (which
 * re-words it in the browser's own zone after mount), so both paths
 * produce word-identical lines (Q-5).
 */
export function statusLineWords(
  zone: string,
  state: {
    paused: boolean;
    pausedBy: string;
    pausedAt: Date | null;
    onDutySince: Date | null;
  },
): string {
  if (state.paused) {
    return `Paused by ${state.pausedBy}${
      state.pausedAt ? ` at ${activityTime(state.pausedAt, zone)}` : ''
    }. Messages are still sorted, and nothing is drafted or sent.`;
  }
  return state.onDutySince ? onDutyLine(state.onDutySince, new Date(), zone) : AMI_NO_CLOCK_LINE;
}

/** One rendered activity log row: what the Ami screen's log draws. */
export interface AmiActivityView {
  id: string;
  /** The row's raw instant (ISO) — the client leaf re-renders `time` in
   * the browser's own zone from it (todo_A5kNVApy). */
  at: string;
  time: string;
  headline: string;
  /** The evidence line under the headline (the prototype's second line). */
  evidence: string | null;
  context: string | null;
  chip: ActivityChip;
  /** CK-4: Ami's own step (true) or a person's (false) — the feed's section split. */
  byAmi: boolean;
}

/** One page of the activity log: the rows plus the cursor to the next older page. */
export interface AmiActivityPage {
  rows: AmiActivityView[];
  /** Opaque cursor for the "Show older" control; null when the log's end is reached. */
  nextCursor: string | null;
}

/** The log's end line (todo_FcBLXcfK): the honest end, in Q-5's words. */
export const ACTIVITY_END_LINE = 'That is everything Ami has done.';

/** The log row the workspace feed draws for one data row (page and action share it). */
export function toActivityView(
  row: ActivityRow,
  timeZone: string = runtimeTimeZone(),
): AmiActivityView {
  return {
    id: row.entry.id,
    at: new Date(row.entry.createdAt).toISOString(),
    time: activityTime(new Date(row.entry.createdAt), timeZone),
    headline: activityHeadline(row),
    context: activityContext(row),
    evidence: activityEvidence(row),
    chip: activityChip(
      row.entry.action,
      row.entry.actorType,
      row.holeOwnerName,
      row.draftApprovedByName,
    ),
    byAmi: row.entry.actorType === 'ami',
  };
}

/** The stat's value words: `38`, `2 min`. */
export function firstReplyWords(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr`;
}
