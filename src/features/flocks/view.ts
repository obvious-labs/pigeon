/**
 * The Flocks screens' view functions: pure turns from data rows to the
 * words and shapes the prototype draws. No database, no connectors, so
 * they are unit-testable on their own (K-1, K-4, K-7 to K-12).
 */
import type { StepItem } from '@design/patterns/flocks/steps/Steps';

import { DAY_MS } from '@/core/shared/time';
import { runtimeTimeZone, zoneDayName, zoneDayShort, zoneDaysBetween } from '@/core/shared/dates';

import {
  EMULATED_GITHUB_REPO,
  NO_ISSUE_META,
  RETURN_FLIGHT_NO_ISSUE_WORDS,
  UPDATE_NOT_SENT_WORDS,
  issueStatusLabel,
  RETURN_FLIGHT_OFF_WORDS,
  MERGED_CHIP_LABEL,
  PULL_REQUEST_LINK_LABEL,
  pullRequestClosedLine,
  pullRequestMergedLine,
  pullRequestOpenLine,
  returnFlightArmedWords,
  returnFlightDisarmedLine,
  returnFlightLandedSilentWords,
  returnFlightLandedWords,
  returnFlightPartialWords,
} from '../../core/flocks/copy';
/** The prototype's chip tints per issue status. */
const STATUS_TONES: Record<string, 'neutral' | 'violet' | 'green' | 'solid'> = {
  investigating: 'violet',
  in_review: 'solid',
  shipped: 'green',
};

/**
 * The link form's opening repo (GH-1, todo_OYwI6hF9): the flock's linked
 * repo — validated when it was linked — or, only where the emulated double
 * actually serves reads, the demo draw's repo. A deployed workspace with no
 * linked issue gets an empty field with honest guidance, never a fabricated
 * default the form would then refuse every number against.
 */
export function linkFormDefaultRepo(linkedRepo: string | null, emulated: boolean): string {
  if (linkedRepo) return linkedRepo;
  return emulated ? EMULATED_GITHUB_REPO : '';
}

/** The Return flight card's view, as the detail page draws it (K-7, K-8). */
interface ReturnFlightView {
  armed: boolean;
  /** The card's main line, per the card's state. */
  words: string;
  /** The disarmed card's second line: who switched it off, and how to undo. */
  offWords?: string;
  /** The preview note (K-8), shown while nothing has been sent. */
  preview?: { subject: string; body: string };
  /** The partial list (K-11): who was missed and why. */
  missed?: { name: string; reason: string }[];
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const CHANNEL_NAMES: Record<string, string> = {
  gmail: 'Gmail',
  slack: 'Slack',
  chat: 'Chat',
};

/** The prototype's day word for a date inside the last week. */
function dayName(date: Date, now: Date): string {
  const days = Math.floor((now.getTime() - date.getTime()) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return DAY_NAMES[date.getUTCDay()]!;
}

/**
 * The prototype's "Since" word for a date: yesterday, then the day name
 * within the week ("Since Monday"), otherwise the short date ("Since
 * Sep 22"). Day names resolve in the workspace's zone (U-16) — the
 * server runtime's on self-hosted deployments — so the chip never names
 * a day that has not happened where the workspace is; callers pass an
 * explicit IANA zone to pin it, defaulting to the runtime's.
 */
export function sinceChipWord(
  createdAt: Date,
  now: Date,
  timeZone: string = runtimeTimeZone(),
): string {
  const days = zoneDaysBetween(createdAt, now, timeZone);
  if (days === 1) {
    return 'yesterday';
  }
  if (days >= 0 && days < 7) {
    return zoneDayName(createdAt, timeZone);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(createdAt);
}

/** "Gmail, Thu" — the channel the person wrote on, and the day. */
export function memberVia(channel: string | null, at: Date, _now: Date): string {
  const name = channel === null ? 'Gmail' : (CHANNEL_NAMES[channel] ?? channel);
  const day = DAY_NAMES[at.getUTCDay()]!.slice(0, 3);
  return `${name}, ${day}`;
}

/**
 * The four-day arrival counts for a flock's trend bars, oldest first,
 * today last. Days before the flock existed count as zero.
 */
export function arrivalCounts(lastMessages: Date[], now: Date): number[] {
  const dayStart = (d: Date): Date => {
    const copy = new Date(d);
    copy.setUTCHours(0, 0, 0, 0);
    return copy;
  };
  const today = dayStart(now);
  const counts: number[] = [0, 0, 0, 0];
  for (const at of lastMessages) {
    const offset = Math.round((dayStart(at).getTime() - today.getTime()) / 86_400_000);
    if (offset >= -3 && offset <= 0) {
      counts[3 + offset]! += 1;
    }
  }
  return counts;
}

/** The card's mini-bars: each day's height as a share of the peak day. */
export function miniBarHeights(counts: number[]): number[] {
  const peak = Math.max(...counts, 1);
  return counts.map((count) => (count === 0 ? 8 : Math.max(Math.round((count / peak) * 100), 8)));
}

/**
 * The arrivals chart's four day labels, oldest first, with `today` on
 * the last (the prototype's ", so far" bar). Names resolve in the
 * workspace's zone (U-16) — the server runtime's on self-hosted
 * deployments — so the last bar never names a day that has not
 * happened where the workspace is.
 */
export function arrivalDayLabels(
  now: Date,
  timeZone: string = runtimeTimeZone(),
): { full: string; short: string; today: boolean }[] {
  return [3, 2, 1, 0].map((back) => {
    // Shift the instant, not a host-zone calendar date: the label
    // formatters re-derive the calendar day in the target zone, so the
    // result never depends on the server's own zone (a whole 24h step
    // can straddle a DST shift in the target zone, which only ever
    // affects the exact boundary hour, not the day names' ordering).
    const day = new Date(now.getTime() - back * DAY_MS);
    return {
      full: zoneDayName(day, timeZone),
      short: zoneDayShort(day, timeZone),
      today: back === 0,
    };
  });
}

/**
 * The list card's meta line, from the prototype's per-flock words. The
 * no-issue card's "Steady trickle." sentence is NO_ISSUE_META; here the
 * linked-issue cards get their linked-to words.
 */
export function flockCardMeta(input: {
  issueNumber: number | null;
  returnFlightArmed: boolean;
  memberCount: number;
}): string {
  if (input.issueNumber === null) {
    return NO_ISSUE_META;
  }
  if (input.returnFlightArmed) {
    return `Linked to #${input.issueNumber}. Return flight is armed for all ${input.memberCount}.`;
  }
  return `Linked to #${input.issueNumber}.`;
}

/**
 * The list card's trend word (K-1): the prototype labels each card's bars
 * Slowing down, Steady, or Growing. Growing when the newest day is the
 * series' peak, slowing when it falls well below the first day, steady
 * otherwise.
 */
export function trendWord(counts: number[]): string {
  const seen = counts.filter((count) => count > 0);
  if (seen.length < 2) {
    return 'Steady';
  }
  const first = seen[0]!;
  const last = seen[seen.length - 1]!;
  const peakBeforeLast = Math.max(...seen.slice(0, -1));
  if (last > peakBeforeLast) return 'Growing';
  if (last < first * 0.67) return 'Slowing down';
  return 'Steady';
}

/** The issue chip's tone, from the stored status. */
function issueChipTone(status: string): 'neutral' | 'violet' | 'green' | 'solid' {
  return STATUS_TONES[status] ?? 'neutral';
}

/**
 * The linked-issue card's chip when the fix's pull request has merged
 * (W-56b, D-4): the chip reads Merged in the shipped tone — a merged PR
 * is the same green as a shipped fix, composed from the existing chip.
 */
export function issueChipForPullRequest(
  pullRequest: { state: string } | null,
  status: string,
): { label: string; tone: 'neutral' | 'violet' | 'green' | 'solid' } {
  if (pullRequest?.state === 'merged') {
    return { label: MERGED_CHIP_LABEL, tone: 'green' };
  }
  return { label: issueStatusLabel(status), tone: issueChipTone(status) };
}

/**
 * The linked-issue card's pull-request meta line (W-56b, D-4): the PR's
 * number as the link and its live state as the words, in the
 * flocks-list "Linked to #212" pattern. No read, no fabricated state —
 * the caller renders nothing when the live read came back null.
 */
export function pullRequestMeta(pr: { number: number; state: string; url: string }): {
  words: string;
  linkLabel: string;
  url: string;
} {
  const words =
    pr.state === 'merged'
      ? pullRequestMergedLine(pr.number)
      : pr.state === 'open'
        ? pullRequestOpenLine(pr.number)
        : pullRequestClosedLine(pr.number);
  return { words, linkLabel: PULL_REQUEST_LINK_LABEL, url: pr.url };
}

/**
 * The linked-issue progress steps (K-4, K-6) with the prototype's sentence
 * shape, filled from the build's own timestamps: the flock's creation for
 * Reported, the link's for Linked. The prototype's per-step facts the
 * schema does not store (a pull request number, a reviewer) are not
 * invented here; the current step says where the fix stands, plainly.
 * When the live PR read reports the fix merged, the trailing Shipped step
 * becomes the Merged step (D-4) and carries the pull request's number —
 * the one per-step fact the live read does supply. When the stored status
 * says shipped but no merged read came back, the trailing step stays
 * Shipped and drops the Not yet variant (drift D1, art_yMAg2b8E): the fix
 * has shipped, so the step composes that honestly instead of claiming
 * the opposite.
 */
export function issueProgressStepsFromDates(
  status: string,
  dates: { reported: Date; linked: Date },
  now: Date,
  pullRequest?: { number: number; state: string } | null,
): StepItem[] {
  const label = issueStatusLabel(status);
  const reported = dayName(dates.reported, now);
  const linked = dayName(dates.linked, now);
  const merged = pullRequest?.state === 'merged';
  const shipped = status === 'shipped';
  return [
    {
      title: 'Reported',
      detail: `${reported}. First messages matched by Ami.`,
      state: 'done',
    },
    {
      title: 'Linked',
      detail: `${linked}. Issue linked from the flock.`,
      state: 'done',
    },
    {
      title: label,
      detail: `Since ${linked}.`,
      state: shipped ? 'done' : 'current',
    },
    merged
      ? {
          title: 'Merged',
          detail: `Pull request #${pullRequest?.number ?? ''} merged.`,
          state: 'done',
        }
      : shipped
        ? // Drift D1: a shipped fix never reads Not yet. The schema stores
          // no shipped date, so the step states the fact plainly.
          { title: 'Shipped', detail: 'The fix has shipped.', state: 'done' }
        : { title: 'Shipped', detail: 'Not yet.', state: 'next' },
  ];
}

/** The Return flight card's view (K-7, K-8, K-9, K-10, K-11). */
export function returnFlightView(input: {
  armed: boolean;
  issueNumber: number | null;
  memberCount: number;
  outcome: string | null;
  told: number;
  failed: number;
  missed: { name: string; reason: string }[];
  /** The most recent arm event, for the disarmed card's line. */
  lastEvent: { event: string; actorName: string | null; createdAt: Date } | null;
  preview: { subject: string; body: string } | null;
  now: Date;
}): ReturnFlightView {
  // K-11: the flight's persisted outcome names the partial case directly,
  // so a delivery failure is visible even though the flock did land.
  const landed = input.outcome === 'flock_landed' || input.outcome === 'partial';
  if (landed && input.failed > 0) {
    return {
      armed: true,
      words: returnFlightPartialWords(
        input.issueNumber ?? 0,
        input.told,
        input.told + input.failed,
      ),
      missed: input.missed,
    };
  }
  if (landed && input.told > 0) {
    return {
      armed: true,
      words: returnFlightLandedWords(input.issueNumber ?? 0, input.told),
    };
  }
  if (landed && !input.armed) {
    // K-10: the flock landed and nothing was sent.
    return {
      armed: false,
      words: returnFlightLandedSilentWords(input.issueNumber ?? 0),
    };
  }
  if (landed) {
    return {
      armed: true,
      words: returnFlightLandedWords(input.issueNumber ?? 0, input.told),
    };
  }
  if (input.issueNumber === null) {
    return { armed: false, words: RETURN_FLIGHT_NO_ISSUE_WORDS };
  }
  if (input.armed) {
    return {
      armed: true,
      words: returnFlightArmedWords(input.issueNumber, input.memberCount),
      preview: input.preview ?? undefined,
    };
  }
  return {
    armed: false,
    words: RETURN_FLIGHT_OFF_WORDS,
    offWords:
      input.lastEvent?.event === 'disarmed' && input.lastEvent.actorName
        ? returnFlightDisarmedLine(input.lastEvent.actorName, input.lastEvent.createdAt, input.now)
        : undefined,
    preview: input.preview ?? undefined,
  };
}

/** The landed list's green line (K-1). */
export function landedLine(input: {
  memberCount: number;
  landedAt: Date;
  told: number;
  now: Date;
}): string {
  const when = dayName(input.landedAt, input.now);
  if (input.told > 0) {
    return `${input.memberCount} people. Fixed ${when}, and all ${input.told} were told the same hour.`;
  }
  return `${input.memberCount} people. Fixed ${when}.`;
}

/**
 * The header's teams chip (the prototype's "14 teams"): the distinct
 * companies in the flock. Null when no member names one — the prototype
 * never draws a zero-teams chip, so the chip is omitted instead.
 */
export function teamsChipLabel(companies: (string | null)[]): string | null {
  const distinct = new Set(companies.filter((company) => company !== null && company !== ''));
  const count = distinct.size;
  if (count === 0) {
    return null;
  }
  return count === 1 ? '1 team' : `${count} teams`;
}

/**
 * One "Said to the flock so far" entry (K-12), the prototype's two shapes:
 * a fresh update says who sent it and how many it reached ("Sent to all 41
 * by Wren just now."), an older one says only the weekday ("Sent to all on
 * Tuesday.").
 */
export function flockUpdateLine(input: {
  body: string;
  sentByName: string;
  toldCount: number;
  createdAt: Date;
  now: Date;
}): string {
  // A failed update never reads as a send (woc_er7 defect 2): with no
  // one told, the record line says the honest failure words, not a count.
  if (input.toldCount === 0) {
    return `“${input.body}” ${UPDATE_NOT_SENT_WORDS}`;
  }
  const fresh = input.now.getTime() - input.createdAt.getTime() < 3_600_000;
  const when = fresh
    ? `by ${input.sentByName} just now`
    : `on ${DAY_NAMES[input.createdAt.getUTCDay()]!}`;
  const audience = fresh ? `all ${input.toldCount}` : 'all';
  return `“${input.body}” Sent to ${audience} ${when}.`;
}
