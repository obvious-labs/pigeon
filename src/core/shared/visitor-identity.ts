/**
 * How the codebase recognizes a widget visitor's synthesized customer row.
 * Shared because both sides need it: the data-access upsert stamps the
 * marker onto the row, and the inbox screens use it to tell a "Chat
 * visitor …" row from a real customer — a marker name is not a name to
 * quote back in a notice (CK-5).
 */

/** Marker email the visitor upsert starts from; a real address replaces it (C-9). */
export const SYNTHETIC_EMAIL_DOMAIN = '@chat.pigeon.invalid';

/** True when the email is the synthesized marker, so the person has no real name yet. */
export function isSyntheticVisitorEmail(email: string | null | undefined): boolean {
  return email !== null && email !== undefined && email.endsWith(SYNTHETIC_EMAIL_DOMAIN);
}

/** The visitor's real address, or null while they gave none (C-9, D-16). */
export function realVisitorEmail(email: string | null | undefined): string | null {
  return isSyntheticVisitorEmail(email) ? null : (email ?? null);
}
