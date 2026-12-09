/**
 * The workspace name rule (W-5): a work address names the workspace after the
 * company (ops@acme.example -> "Acme"); a personal address names it after the
 * person (sam@gmail.com -> "Sam's workspace"). Never the mail provider's own
 * name — the criteria call that out explicitly. The pure string pieces it
 * builds on live in `@/core/shared/names` and `@/core/shared/text`.
 */
import { personNameFromLocalPart, splitEmailAddress } from '@/core/shared/names';
import { capitalize } from '@/core/shared/text';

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

export function isPersonalEmailDomain(domain: string): boolean {
  return PERSONAL_EMAIL_DOMAINS.has(domain.toLowerCase());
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
