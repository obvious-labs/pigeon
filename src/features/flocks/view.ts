/**
 * The Flocks screens' view functions: pure turns from data rows to the
 * words and shapes the prototype draws. No database, no connectors, so
 * they are unit-testable on their own (K-1, K-4, K-7 to K-12).
 */
import type { StepItem } from '../../../design/system/patterns/flocks/steps/Steps';

import {
  ISSUE_STATUS_LABELS,
  RETURN_FLIGHT_NO_ISSUE_WORDS,
  issueStatusLabel,
  RETURN_FLIGHT_OFF_WORDS,
  returnFlightArmedWords,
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

export type FlockStatus = 'in_the_air' | 'landed' | 'dismissed';

export interface FlockCardView {
  id: string;
  title: string;
  memberCount: number;
  /** The pigeonhole's name, e.g. "Bug" (the prototype's first chip). */
  kind: string | null;
  since: Date;
  issueNumber: number | null;
  issueStatus: string | null;
  returnFlightArmed: boolean;
  /** The card's one meta line, from the prototype's per-flock words. */
  meta: string;
  /** Four arrival counts, oldest first; the mini bars draw them. */
  arrivals: number[];
}

export interface LandedFlockView {
  id: string;
  title: string;
  memberCount: number;
  landedAt: Date;
  /** The prototype's green line: who was told, and when. */
  line: string;
}

export interface HunchBannerView {
  hunchId: string;
  sampleSize: number;
  /** The banner's second line: what the messages look like. */
  line: string;
}

export interface FlockMemberView {
  conversationId: string;
  name: string;
  quote: string;
  /** The channel and day the person wrote on, e.g. "Gmail, Thu". */
  via: string;
}

export interface IssueProgressView {
  repo: string;
  issueNumber: number;
  url: string;
  status: string;
  steps: StepItem[];
}

export interface ReturnFlightView {
  armed: boolean;
  /** The card's main line, per the card's state. */
  words: string;
  /** The preview note (K-8), shown while nothing has been sent. */
  preview?: { subject: string; body: string };
  /** The partial list (K-11): who was missed and why. */
  missed?: { name: string; reason: string }[];
  /** The change log (K-7), oldest first. */
  log?: { when: Date; detail: string }[];
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const CHANNEL_NAMES: Record<string, string> = {
  gmail: 'Gmail',
  slack: 'Slack',
  chat: 'Chat',
};

/** The prototype's day word for a date inside the last week. */
function dayName(date: Date, now: Date): string {
  const days = Math.floor((now.getTime() - date.getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return DAY_NAMES[date.getDay()]!;
}

/** "Gmail, Thu" — the channel the person wrote on, and the day. */
export function memberVia(channel: string | null, at: Date, _now: Date): string {
  const name = channel === null ? 'Gmail' : (CHANNEL_NAMES[channel] ?? channel);
  const day = DAY_NAMES[at.getDay()]!.slice(0, 3);
  return `${name}, ${day}`;
}

/**
 * The four-day arrival counts for a flock's trend bars, oldest first,
 * today last. Days before the flock existed count as zero.
 */
export function arrivalCounts(lastMessages: Date[], now: Date): number[] {
  const dayStart = (d: Date): Date => {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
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

/** The list card's meta line, from the prototype's per-flock words. */
export function flockCardMeta(input: {
  issueNumber: number | null;
  returnFlightArmed: boolean;
  memberCount: number;
}): string {
  if (input.issueNumber === null) {
    return 'Steady trickle. Nobody has decided whether to build it.';
  }
  if (input.returnFlightArmed) {
    return `Linked to #${input.issueNumber}. Return flight is armed for all ${input.memberCount}.`;
  }
  return `Linked to #${input.issueNumber}.`;
}

/** The issue chip's tone, from the stored status. */
export function issueChipTone(status: string): 'neutral' | 'violet' | 'green' | 'solid' {
  return STATUS_TONES[status] ?? 'neutral';
}

/** The linked issue's progress steps (K-4, K-6), from the stored status. */
export function issueProgressSteps(status: string): StepItem[] {
  const label = issueStatusLabel(status);
  const stateOf = (step: string): StepItem['state'] =>
    step === status ? 'current' : ISSUE_STATUS_LABELS[step] === undefined ? 'next' : 'done';
  return [
    {
      title: 'Reported',
      detail: 'The first messages matched by Ami.',
      state: 'done',
    },
    {
      title: 'Linked',
      detail: 'The issue was linked from the flock.',
      state: 'done',
    },
    {
      title: label,
      detail: 'Where the fix stands now.',
      state: stateOf(status),
    },
    {
      title: 'Shipped',
      detail: 'Not yet.',
      state: status === 'shipped' ? 'current' : 'next',
    },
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
  log: { when: Date; detail: string }[];
  preview: { subject: string; body: string } | null;
}): ReturnFlightView {
  const landed = input.outcome === 'flock_landed';
  if (landed && input.failed > 0) {
    return {
      armed: true,
      words: returnFlightPartialWords(input.issueNumber ?? 0, input.told, input.told + input.failed),
      missed: input.missed,
      log: input.log,
    };
  }
  if (landed && input.told > 0) {
    return {
      armed: true,
      words: returnFlightLandedWords(input.issueNumber ?? 0, input.told),
      log: input.log,
    };
  }
  if (landed && !input.armed) {
    // K-10: the flock landed and nothing was sent.
    return {
      armed: false,
      words: returnFlightLandedSilentWords(input.issueNumber ?? 0),
      log: input.log,
    };
  }
  if (landed) {
    return {
      armed: true,
      words: returnFlightLandedWords(input.issueNumber ?? 0, input.told),
      log: input.log,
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
      log: input.log,
    };
  }
  return {
    armed: false,
    words: RETURN_FLIGHT_OFF_WORDS,
    preview: input.preview ?? undefined,
    log: input.log,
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

/** The hunch banner's second line (K-2). */
export function hunchBannerLine(sampleSize: number, subject: string): string {
  return `"${subject}" from ${sampleSize} different teams.`;
}
