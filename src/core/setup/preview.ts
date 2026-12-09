/**
 * The step-1 past-mail preview's view model (the hardcoded-samples defect,
 * 2026-12-09): the connected branch's "Bring in past mail?" list used to
 * render the first-run prototype's placeholder rows as product copy. These
 * pure helpers turn the messages the setup read already fetches (never
 * persisted) into honest preview rows: the sender as the header names them,
 * the real subject, the real timestamp.
 */
import type { IncomingEmail } from '@/integrations/gmail/types';

/** One preview row: exactly what the message headers said, nothing invented. */
export interface RecentMailPreviewRow {
  /** The message's thread id, the list row's stable key. */
  id: string;
  /** The From header's display name, or the bare address when it has none. */
  sender: string;
  subject: string;
  /** The raw received date string; the edge formats it for display. */
  receivedAt: string;
}

/** The preview shows a handful of rows, not the whole read. */
const PREVIEW_MAX = 3;

/**
 * The From header's display name: `"Nell Abara <nell@x.example>"` is Nell
 * Abara, a bare address stays the address, and a nameless angled address
 * (`<nell@x.example>`) degrades to the address. Never a guessed name.
 */
export function senderName(from: string): string {
  const angled = from.match(/^\s*(?:"?([^"<]*)"?\s*)?<([^>]*)>\s*$/);
  if (angled) {
    const name = (angled[1] ?? '').trim();
    if (name) return name;
    return (angled[2] ?? '').trim();
  }
  return from.trim();
}

/**
 * The prototype's timestamp shape ("Nov 12, 10:32 AM") from the message's
 * real received date. An unparseable date returns an empty string — the row
 * then shows no time rather than an invented one.
 */
export function formatPreviewTime(receivedAt: string): string {
  const date = new Date(receivedAt);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/**
 * The newest messages first, capped at the preview's handful. Messages with
 * an unparseable date sort after the dated ones in their original order —
 * they still show, without a time. Gmail's list order is not trusted for
 * display; the parsed dates decide.
 */
export function recentPreviewRows(
  messages: IncomingEmail[],
  max = PREVIEW_MAX,
): RecentMailPreviewRow[] {
  const dated = messages.map((message, index) => ({
    message,
    index,
    at: Date.parse(message.receivedAt),
  }));
  const order = dated.sort((a, b) => {
    const aValid = !Number.isNaN(a.at);
    const bValid = !Number.isNaN(b.at);
    if (aValid && bValid) return b.at - a.at;
    if (aValid !== bValid) return aValid ? -1 : 1;
    return a.index - b.index;
  });
  return order.slice(0, max).map(({ message }) => ({
    id: message.threadId,
    sender: senderName(message.from),
    subject: message.subject,
    receivedAt: message.receivedAt,
  }));
}
