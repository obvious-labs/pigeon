import { describe, expect, it } from 'vitest';

import {
  companyNameFromDomain,
  isPersonalEmailDomain,
  personDisplayName,
  personNameFromLocalPart,
  slugifyWorkspaceName,
  splitEmailAddress,
  workspaceNameForEmail,
} from './naming';

/**
 * The workspace name rule (W-5) at the unit level: company domains name the
 * company, personal providers name the person, and the mail provider's own
 * name never appears in a workspace's name.
 */

describe('splitEmailAddress', () => {
  it('splits at the last @', () => {
    expect(splitEmailAddress('ops@acme.example')).toEqual({ local: 'ops', domain: 'acme.example' });
    expect(splitEmailAddress('a.b+c@mail.acme.example')).toEqual({
      local: 'a.b+c',
      domain: 'mail.acme.example',
    });
  });

  it('refuses an address without a usable @ — callers validate first', () => {
    expect(() => splitEmailAddress('not-an-email')).toThrow();
    expect(() => splitEmailAddress('@acme.example')).toThrow();
    expect(() => splitEmailAddress('ops@')).toThrow();
  });
});

describe('isPersonalEmailDomain', () => {
  it('recognizes the common personal providers', () => {
    expect(isPersonalEmailDomain('gmail.com')).toBe(true);
    expect(isPersonalEmailDomain('GMAIL.COM')).toBe(true);
    expect(isPersonalEmailDomain('icloud.com')).toBe(true);
  });

  it('treats everything else as a company domain', () => {
    expect(isPersonalEmailDomain('acme.example')).toBe(false);
    expect(isPersonalEmailDomain('acme-gmail.com')).toBe(false);
  });
});

describe('personNameFromLocalPart', () => {
  it('takes the first name token, dropping separators and digits', () => {
    expect(personNameFromLocalPart('sam')).toBe('Sam');
    expect(personNameFromLocalPart('sam.smith42')).toBe('Sam');
    expect(personNameFromLocalPart('nell_j+12')).toBe('Nell');
  });
});

describe('companyNameFromDomain', () => {
  it('names the company from the domain, skipping suffixes and filler', () => {
    expect(companyNameFromDomain('acme.example')).toBe('Acme');
    expect(companyNameFromDomain('acme-corp.example')).toBe('Acme Corp');
    expect(companyNameFromDomain('mail.acme.co.uk')).toBe('Acme');
    expect(companyNameFromDomain('acme.com.au')).toBe('Acme');
  });
});

describe('workspaceNameForEmail (the W-5 rule)', () => {
  it('names a work address after the company', () => {
    expect(workspaceNameForEmail('ops@acme.example')).toBe('Acme');
  });

  it('names a personal address after the person, never the provider', () => {
    expect(workspaceNameForEmail('sam@gmail.com')).toBe("Sam's workspace");
    expect(workspaceNameForEmail('sam@gmail.com').toLowerCase()).not.toContain('gmail');
  });
});

describe('slugifyWorkspaceName', () => {
  it('keeps letters and numbers, joined by dashes', () => {
    expect(slugifyWorkspaceName('Acme')).toBe('acme');
    expect(slugifyWorkspaceName("Sam's workspace")).toBe('sams-workspace');
    expect(slugifyWorkspaceName('Acme Corp!')).toBe('acme-corp');
  });
});

describe('personDisplayName (W-60, W-79, T2)', () => {
  it('keeps a name the row already has', () => {
    expect(personDisplayName('Wren Castellanos', 'wren@birdseed.example')).toBe(
      'Wren Castellanos',
    );
  });

  it('derives a name from the address when the row is blank', () => {
    // Magic-link rows created before the auth create-hook filled names at
    // the source: the account menu and member card drew a blank (W-60, T2).
    expect(personDisplayName(null, 'kwame.oyelaran@birdseed.example')).toBe('Kwame');
    expect(personDisplayName('', 'nell@gmail.com')).toBe('Nell');
  });

  it('trims whitespace-only names to the derived one', () => {
    expect(personDisplayName('   ', 'sam.smith@acme.example')).toBe('Sam');
  });

  it('returns an empty string for an unusable address rather than a crash', () => {
    expect(personDisplayName(null, 'not-an-email')).toBe('');
  });
});
