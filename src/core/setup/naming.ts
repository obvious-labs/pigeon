/**
 * The workspace name rule (W-5): a work address names the workspace after the
 * company (ops@acme.example -> "Acme"); a personal address names it after the
 * person (sam@gmail.com -> "Sam's workspace"). Never the mail provider's own
 * name — the criteria call that out explicitly.
 */

/** Email providers where the local part is a person, not a company. */
const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'hotmail.co.uk',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'ymail.com',
  'zoho.com',
  'gmx.com',
  'hey.com',
  'fastmail.com',
]);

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

export function isPersonalEmailDomain(domain: string): boolean {
  return PERSONAL_EMAIL_DOMAINS.has(domain.toLowerCase());
}

/** A person's name from the local part: first token, dots and digits dropped. */
export function personNameFromLocalPart(local: string): string {
  const token = local.split(/[._\-+\d]+/).filter(Boolean)[0] ?? local;
  return capitalize(token);
}

/**
 * A company name from the address's domain. Two-part public suffixes
 * (co.uk, com.au) are dropped with the rest of the suffix; internal words
 * ("mail", "support") are not company names and are dropped too.
 */
export function companyNameFromDomain(domain: string): string {
  const labels = domain.toLowerCase().split('.').filter(Boolean);
  const twoPartSuffix = /^(co|com|org|net|gov|ac)\.[a-z]{2}$/;
  const skip = new Set(['mail', 'email', 'web', 'www', 'site', 'webmail']);
  // Skip the TLD, then a second suffix label, then filler labels.
  let i = labels.length - 2;
  if (i > 0 && twoPartSuffix.test(labels.slice(-2).join('.'))) i -= 1;
  while (i > 0 && skip.has(labels[i] ?? '')) i -= 1;
  const label = labels[i] ?? labels[0] ?? domain;
  return label
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(capitalize)
    .join(' ');
}

/**
 * The workspace's name (W-5):
 * - ops@acme.example        -> Acme
 * - hello@acme-corp.example -> Acme Corp
 * - sam@gmail.com           -> Sam's workspace
 */
export function workspaceNameForEmail(email: string): string {
  const { local, domain } = splitEmailAddress(email);
  if (isPersonalEmailDomain(domain)) {
    return `${personNameFromLocalPart(local)}'s workspace`;
  }
  return companyNameFromDomain(domain);
}

/** URL-safe slug for the organization row; uniqueness is applied by callers. */
export function slugifyWorkspaceName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // Apostrophes live inside a word ("Sam's workspace" -> "sams"), not
    // between words, so they vanish instead of becoming a dash.
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'workspace' : slug;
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

function capitalize(word: string): string {
  if (word === '') return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}
