/**
 * Layer-neutral name helpers: how an address or a full name becomes the
 * short forms the screens show. Pure string work — no policy, no database.
 */
import { capitalize } from './text';

/** A person's first name: the first whitespace-delimited word. */
export function firstNameOf(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

/**
 * Up to two uppercased initials ("Wren Castellanos" -> "WC"). Empty words
 * from padded names are skipped, so ' Wren Castellanos' still reads "WC".
 */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export interface EmailParts {
  local: string;
  domain: string;
}

/**
 * Splits an address that has already passed validation. Throws on an address
 * without a single @ — callers validate first; this is not the validator.
 */
export function splitEmailAddress(email: string): EmailParts {
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) {
    throw new Error(`Not a parsed email address: ${email}`);
  }
  return { local: email.slice(0, at), domain: email.slice(at + 1).toLowerCase() };
}

/** A person's name from the local part: first token, dots and digits dropped. */
export function personNameFromLocalPart(local: string): string {
  const token = local.split(/[._\-+\d]+/).filter(Boolean)[0] ?? local;
  return capitalize(token);
}

/**
 * The person's display name: their name when the user row has one, else a
 * name derived from the address. Magic-link sign-ins before the create-hook
 * filled names at the source left rows empty (W-60, W-79) — those rows still
 * render a person, never a blank.
 */
export function personDisplayName(name: string | null | undefined, email: string): string {
  const trimmed = name?.trim() ?? '';
  if (trimmed !== '') return trimmed;
  try {
    return personNameFromLocalPart(splitEmailAddress(email).local);
  } catch {
    return '';
  }
}
