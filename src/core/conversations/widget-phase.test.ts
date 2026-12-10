/**
 * The phase rule (W-1), pinned as pure logic: the widget polls for a
 * person's reply only in the person phase, so the rule must say 'person'
 * whenever a person owes the thread a reply — in Needs a human, taken
 * over, or promised a person, whoever did the handing off.
 */
import { describe, expect, it } from 'vitest';

import { visitorPhase } from './widget-phase';

function input(overrides: Partial<Parameters<typeof visitorPhase>[0]> = {}) {
  return {
    handedOff: false,
    handoffReason: null,
    assignedToId: null,
    personReplied: false,
    holeAutonomy: 'send',
    amiPaused: false,
    ...overrides,
  };
}

describe('the widget phase rule (W-1)', () => {
  it('keeps ami while Ami holds the thread and nobody is owed a reply', () => {
    expect(visitorPhase(input())).toBe('ami');
  });

  it('reports person for the needs-a-human hole (either side\u2019s handoff)', () => {
    expect(visitorPhase(input({ handedOff: true }))).toBe('person');
  });

  it('reports person for the Needs a human mark (W-34), whoever set it', () => {
    expect(visitorPhase(input({ handoffReason: 'legal_and_security' }))).toBe('person');
  });

  it('reports person once a person has taken the thread (assigned)', () => {
    expect(visitorPhase(input({ assignedToId: 'usr-imani' }))).toBe('person');
  });

  it('reports person once a person has replied', () => {
    expect(visitorPhase(input({ personReplied: true }))).toBe('person');
  });

  it('reports person while the hole\u2019s leash is below Send \u2014 Ami holds, a person follows up (W-28)', () => {
    expect(visitorPhase(input({ holeAutonomy: 'draft_only' }))).toBe('person');
  });

  it('reports person while the plan meter holds Ami (W-67)', () => {
    expect(visitorPhase(input({ amiPaused: true }))).toBe('person');
  });

  it('treats a thread whose hole cannot be read as one a person may answer', () => {
    expect(visitorPhase(input({ holeAutonomy: undefined }))).toBe('person');
  });
});
