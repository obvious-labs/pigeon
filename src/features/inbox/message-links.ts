/**
 * Message-body linkification (the Dec 9 sweep, D-18): a URL in a message
 * is a link — target="_blank" with rel="noopener nofollow" (the Dec 10
 * drift walk), wrapped by the bubble's own
 * `overflow-wrap: anywhere` — instead of plain text.
 *
 * Pure segmentation, no HTML: the renderer (ThreadMessage) turns the
 * segments into anchors, so no message text ever passes through
 * dangerouslySetInnerHTML. A URL keeps its scheme (http/https); trailing
 * sentence punctuation stays out of the href.
 */

const URL_PATTERN = /https?:\/\/[^\s<>"']+/g;

/** Trailing punctuation that reads as sentence, not URL. */
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/;

export interface MessageSegment {
  text: string;
  /** The href when the segment is a URL; null for plain text. */
  url: string | null;
}

/** The message body split into text and link segments, in order. */
export function linkMessageBody(body: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  let cursor = 0;
  for (const match of body.matchAll(URL_PATTERN)) {
    const start = match.index;
    if (start === undefined) {
      continue;
    }
    if (start > cursor) {
      segments.push({ text: body.slice(cursor, start), url: null });
    }
    // A URL that ends a sentence keeps its punctuation out of the href
    // ("…at https://x/y." links the URL, not the period).
    const raw = match[0];
    const trimmed = raw.replace(TRAILING_PUNCTUATION, '');
    if (trimmed === '') {
      // Nothing linkable survived the trim ("https://.") — plain text.
      segments.push({ text: raw, url: null });
      cursor = start + raw.length;
      continue;
    }
    const punctuation = raw.slice(trimmed.length);
    segments.push({ text: trimmed, url: trimmed });
    if (punctuation) {
      segments.push({ text: punctuation, url: null });
    }
    cursor = start + raw.length;
  }
  if (cursor < body.length) {
    segments.push({ text: body.slice(cursor), url: null });
  }
  return segments.length > 0 ? segments : [{ text: body, url: null }];
}
