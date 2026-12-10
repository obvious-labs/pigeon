/**
 * The chat widget's suggested starters (C-6): the exact words the widget
 * offers before the visitor writes anything. Tapping one sends its words
 * as the visitor's message, so the flock grouping needs this list to tell
 * a tap from a written report (Q-5: the words live in one place).
 */

/** The three starters, in the widget's order. */
export const WIDGET_STARTERS = [
  'I have a question about billing',
  'Something isn’t working',
  'How do I get started?',
] as const;

/**
 * Whether the message body is exactly a suggested starter: a tap, not a
 * customer-written message. The widget sends a tap verbatim, so the match
 * is exact, whitespace-trimmed — a visitor who wrote their own sentence
 * that merely resembles a starter keeps counting.
 */
export function isWidgetStarterTap(text: string): boolean {
  const trimmed = text.trim();
  return WIDGET_STARTERS.some((starter) => starter === trimmed);
}
