import { describe, expect, it } from 'vitest';

import {
  firstNameOf,
  initialsOf,
  personDisplayName,
  personNameFromLocalPart,
  splitEmailAddress,
} from './names';

describe('firstNameOf', () => {
  it('takes the first whitespace-delimited word', () => {
    expect(firstNameOf('Wren Castellanos')).toBe('Wren');
  });

  it('returns the name unchanged when there is only one word', () => {
    expect(firstNameOf('Ami')).toBe('Ami');
  });
});

describe('initialsOf', () => {
  it('joins up to two uppercased initials', () => {
    expect(initialsOf('Wren Castellanos')).toBe('WC');
    expect(initialsOf('Wren Amara Castellanos')).toBe('WA'); // first two tokens
    expect(initialsOf('Ami')).toBe('A');
  });

  it('skips whitespace-only words so padded names still read right', () => {
    // Regression: the team-page copy lacked .filter(Boolean) and drew "W"
    // for a leading-space name where the canonical one draws "WC".
    expect(initialsOf(' Wren Castellanos')).toBe('WC');
  });
});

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

describe('personNameFromLocalPart', () => {
  it('takes the first name token, dropping separators and digits', () => {
    expect(personNameFromLocalPart('sam')).toBe('Sam');
    expect(personNameFromLocalPart('sam.smith42')).toBe('Sam');
    expect(personNameFromLocalPart('nell_j+12')).toBe('Nell');
  });
});

describe('personDisplayName (W-60, W-79, T2)', () => {
  it('keeps a name the row already has', () => {
    expect(personDisplayName('Wren Castellanos', 'wren@birdseed.example')).toBe('Wren Castellanos');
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
