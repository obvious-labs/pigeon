/**
 * The feedback module's on-screen copy (W-82). Held in a module with no
 * imports so client components can share the exact words without bundling
 * the server side of the domain (Q-5: copy is owned in one place).
 */

/** The field error when a note is sent empty (Q-4's one line of what to do). */
export const EMPTY_NOTE_ERROR = 'Write the note before sending.';

/** The link to the makers' GitHub issue, once delivery landed (CK-14). */
export const NOTE_ISSUE_LINK_LABEL = 'View on GitHub';
