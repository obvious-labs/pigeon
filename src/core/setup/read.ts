/**
 * Ami's first read (W-8): fetch the connected mailbox's recent messages, ask
 * Ami where each belongs, and tally the results for step 2's scan card.
 * Adapters arrive as arguments — the scripted doubles in tests, the real
 * Gmail and gateway adapters on a deployed environment.
 */
import type { IncomingEmail } from '@/integrations/gmail/types';
import type { AmiModel } from '@/integrations/ami/types';
import { raceDeadline } from '@/integrations/deadline';

/** The scan-card deadline (the /onboarding 504, T7, 2026-12-08): the read
 * runs inside the page render, and the function is killed at 60s, so the
 * read must fit its budget — 50 sequential model calls did not. The read
 * sorts with bounded concurrency and stops launching new sorts at the
 * deadline, tallies what finished, and lets the card say exactly how many
 * messages were read. */
const SETUP_READ_BUDGET_MS = 25_000;
const SETUP_READ_PER_SORT_MS = 8_000;
const SETUP_READ_CONCURRENCY = 4;

interface ReadTallyEntry {
  pigeonholeId: string;
  pigeonholeName: string;
  count: number;
}

export interface SortRead {
  /** Messages Ami actually sorted. */
  sorted: number;
  /**
   * True when the deadline stopped the read before the mailbox was
   * exhausted (the T7 budget): the tallies cover the messages that were
   * actually sorted, and the step says the read stopped early (woc_er6).
   */
  stoppedEarly?: boolean;
  /**
   * How many recent messages the mailbox fetch returned — the honest
   * denominator for the partial-read sentence (woc_er6). Set only when
   * the read stopped early; a complete read says "your last N messages"
   * and needs no total.
   */
  mailboxTotal?: number;
  /** Tallies per pigeonhole, largest first (the scan card's order). */
  tallies: ReadTallyEntry[];
}

/** Groups sort outcomes by pigeonhole, largest first — the scan card's bars. */
export function tallySortOutcomes(
  outcomes: { pigeonholeId: string; confidence: number }[],
  pigeonholeName: (id: string) => string,
): SortRead {
  const counts = new Map<string, number>();
  for (const outcome of outcomes) {
    counts.set(outcome.pigeonholeId, (counts.get(outcome.pigeonholeId) ?? 0) + 1);
  }
  const tallies = [...counts.entries()]
    .map(([pigeonholeId, count]) => ({
      pigeonholeId,
      pigeonholeName: pigeonholeName(pigeonholeId),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.pigeonholeName.localeCompare(b.pigeonholeName));
  return { sorted: outcomes.length, tallies };
}

export class SetupReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SetupReadError';
  }
}

/**
 * The full read: recent mail in, tallies out. Ami's sort failures stop the
 * read and say so — a silent partial read would draw the wrong picture on
 * step 2. `max` bounds the mailbox fetch; the criteria's demo reads 500, a
 * fresh workspace has far fewer. `budget` bounds the wall clock: sorts run
 * with bounded concurrency, each sort itself races `perSortMs`, and once
 * `deadlineMs` has passed no further sort is launched — the tallies cover
 * the messages that were actually sorted, which the scan card reports
 * honestly ("Ami read your last N messages"). The deadline exists because
 * the read runs inside /onboarding's render: an unbudgeted read hung the
 * function into a 504 (T7, 2026-12-08).
 */
export async function sortRecentMail(
  messages: IncomingEmail[],
  ami: Pick<AmiModel, 'sort'>,
  pigeonholeName: (id: string) => string,
  max = 50,
  budget: { deadlineMs?: number; perSortMs?: number; concurrency?: number } = {},
): Promise<SortRead> {
  const slice = messages.slice(0, max);
  if (slice.length === 0) {
    return { sorted: 0, tallies: [] };
  }
  const deadline = Date.now() + (budget.deadlineMs ?? SETUP_READ_BUDGET_MS);
  const perSortMs = budget.perSortMs ?? SETUP_READ_PER_SORT_MS;
  const concurrency = budget.concurrency ?? SETUP_READ_CONCURRENCY;

  const outcomes: { pigeonholeId: string; confidence: number }[] = [];
  let next = 0;

  async function sortWhileWithinBudget(): Promise<void> {
    while (next < slice.length && Date.now() < deadline) {
      const message = slice[next];
      if (!message) break;
      next += 1;
      try {
        outcomes.push(
          await raceDeadline(
            ami.sort({ conversationId: `setup-${message.threadId}`, text: messageBody(message) }),
            perSortMs,
            () => new Error(`Ami took too long to sort "${message.subject}".`),
          ),
        );
      } catch (error) {
        throw new SetupReadError(
          `Ami could not sort "${message.subject}": ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, slice.length) }, () =>
    sortWhileWithinBudget(),
  );
  // A failed sort stops the read (the semantic above); whichever worker
  // failed first names its message, so rethrow just that reason.
  const settled = await Promise.allSettled(workers);
  const failed = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
  if (failed) throw failed.reason;
  // The deadline is the budget, not an error (woc_er6): when it stopped the
  // read with mailbox left over, the read succeeds with what finished and
  // the flag tells step 2 to say so.
  const stoppedEarly = next < slice.length;
  return stoppedEarly
    ? {
        ...tallySortOutcomes(outcomes, pigeonholeName),
        stoppedEarly,
        mailboxTotal: slice.length,
      }
    : tallySortOutcomes(outcomes, pigeonholeName);
}

function messageBody(message: IncomingEmail): string {
  return `From: ${message.from}\nSubject: ${message.subject}\n\n${message.body}`;
}
