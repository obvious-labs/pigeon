/**
 * Ami's first read (W-8): fetch the connected mailbox's recent messages, ask
 * Ami where each belongs, and tally the results for step 2's scan card.
 * Adapters arrive as arguments — the scripted doubles in tests, the real
 * Gmail and gateway adapters on a deployed environment.
 */
import type { IncomingEmail } from '@/integrations/gmail/types';
import type { AmiModel } from '@/integrations/ami/types';

interface ReadTallyEntry {
  pigeonholeId: string;
  pigeonholeName: string;
  count: number;
}

export interface SortRead {
  /** Messages Ami actually sorted. */
  sorted: number;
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
 * fresh workspace has far fewer.
 */
export async function sortRecentMail(
  messages: IncomingEmail[],
  ami: Pick<AmiModel, 'sort'>,
  pigeonholeName: (id: string) => string,
  max = 50,
): Promise<SortRead> {
  const slice = messages.slice(0, max);
  if (slice.length === 0) {
    return { sorted: 0, tallies: [] };
  }
  const outcomes: { pigeonholeId: string; confidence: number }[] = [];
  for (const message of slice) {
    try {
      outcomes.push(
        await ami.sort({ conversationId: `setup-${message.threadId}`, text: messageBody(message) }),
      );
    } catch (error) {
      throw new SetupReadError(
        `Ami could not sort "${message.subject}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return tallySortOutcomes(outcomes, pigeonholeName);
}

function messageBody(message: IncomingEmail): string {
  return `From: ${message.from}\nSubject: ${message.subject}\n\n${message.body}`;
}
