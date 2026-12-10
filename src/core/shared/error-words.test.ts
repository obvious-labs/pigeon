/**
 * The error-words pattern's own pins (woc_er7): every failure sentence in
 * the shared module must say what happened, what was lost or kept, and the
 * one thing to do. These tests hold the pattern itself, so a drift in any
 * rewritten surface's shared words fails here first.
 */
import { describe, expect, it } from 'vitest';

import {
  CONNECT_WRONG_WORKSPACE,
  MAIL_PREVIEW_FAILED,
  MODEL_DOWN,
  SCREEN_FAILED,
  SETUP_READ_FAILED,
  SESSION_ENDED,
  SORT_TRY_FAILED,
  TRY_AGAIN,
  connectIncompleteWords,
  notSentWords,
  setupReadPartialWords,
} from './error-words';

/** The pattern's three parts, read off a sentence the module produced. */
function patternParts(sentence: string): { happened: boolean; cost: boolean; action: boolean } {
  const action = sentence.includes('Try again');
  const happened = !/\b(please|sorry)\b/i.test(sentence);
  const cost = /nothing (was|is)|still (here|works)|still|kept|you can still/i.test(sentence);
  return { happened, cost, action };
}

describe('the error wording pattern (woc_er7)', () => {
  it('falls back to the designed words when the reason is raw (woc_er7 defect 1)', () => {
    const words = notSentWords('Gmail has no thread 0dffa1e2-9e0a-4c11-b00c-1234567890ab.');
    expect(words).not.toContain('Gmail has no thread');
    expect(words).not.toContain('0dffa1e2');
    expect(words.startsWith('Gmail did not accept the reply.')).toBe(true);
    expect(words).toContain('Your draft is still here. Try again.');
  });

  it('keeps a designed connector reason as the lead (W-39)', () => {
    expect(
      notSentWords('The mailbox is over quota.').startsWith('The mailbox is over quota.'),
    ).toBe(true);
  });

  it('keeps one Try again label for the retry affordance', () => {
    expect(TRY_AGAIN).toBe('Try again');
  });

  it('says what happened, what was kept, and the one action on a refused send', () => {
    const words = notSentWords(null);
    expect(words).toContain('Your draft is still here.');
    expect(words.endsWith('Try again.')).toBe(true);
    expect(patternParts(words)).toEqual({ happened: true, cost: true, action: true });
  });

  it('leads the refused-send words with the connector’s own reason when it gave one (W-39)', () => {
    const words = notSentWords('The mailbox is over quota.');
    expect(words.startsWith('The mailbox is over quota.')).toBe(true);
    expect(words).toContain('Your draft is still here. Try again.');
  });

  it('says nothing was lost when Ami’s model is down (W-44)', () => {
    expect(MODEL_DOWN.words).toContain('Nothing was lost.');
    expect(MODEL_DOWN.action).toBe('Try again in a moment');
    expect(patternParts(MODEL_DOWN.words).cost).toBe(true);
  });

  it('says the screen did not load and nothing was changed on a boundary failure', () => {
    expect(SCREEN_FAILED.words).toBe('The screen did not load. Nothing was changed.');
    expect(SCREEN_FAILED.action).toBe(TRY_AGAIN);
    expect(SCREEN_FAILED.title).toBe('Something went wrong');
  });

  it('says nothing was stored and names the reload when the setup read fails', () => {
    expect(SETUP_READ_FAILED).toContain('The read did not run.');
    expect(SETUP_READ_FAILED).toContain('Nothing was stored.');
    expect(SETUP_READ_FAILED).toContain('Reload this step to try again.');
  });

  it('counts the partial read honestly and keeps the tallies (woc_er6)', () => {
    const words = setupReadPartialWords(7, 50);
    expect(words).toContain('7 of 50 messages were sorted');
    expect(words).toContain('stopped early');
    expect(words).toContain('Reload this step to try again.');
  });

  it('tells the preview reader the step can still continue', () => {
    expect(MAIL_PREVIEW_FAILED).toContain('you can still continue');
  });

  it('says the provider, nothing connected, and the card action on an incomplete connect', () => {
    const words = connectIncompleteWords('Slack');
    expect(words.startsWith('Slack could not be connected')).toBe(true);
    expect(words).toContain('Nothing was connected.');
    expect(words).toContain('Try again from its card.');
    expect(patternParts(words).cost).toBe(true);
  });

  it('never offers Try again when the fix is starting over from this workspace', () => {
    expect(CONNECT_WRONG_WORKSPACE).toContain('Nothing was connected.');
    expect(CONNECT_WRONG_WORKSPACE).not.toMatch(/Try again/);
    expect(CONNECT_WRONG_WORKSPACE.endsWith('Start the connection from this workspace.')).toBe(
      true,
    );
  });

  it('says nothing was changed when the sorting try fails', () => {
    expect(SORT_TRY_FAILED.startsWith('Ami could not sort that')).toBe(true);
    expect(SORT_TRY_FAILED).toContain('Nothing was changed.');
    expect(patternParts(SORT_TRY_FAILED).action).toBe(true);
  });

  it('keeps the draft in the field when the sign-in ends mid-compose (woc_er6)', () => {
    expect(SESSION_ENDED.title).toBe('Your sign-in ended');
    expect(SESSION_ENDED.words).toContain('did not send');
    expect(SESSION_ENDED.words).toContain('Your draft is still here.');
    expect(SESSION_ENDED.action).toBe('Sign in again');
  });

  it('never blames the person and never offers two ways out', () => {
    for (const sentence of [
      notSentWords(null),
      MODEL_DOWN.words,
      SCREEN_FAILED.words,
      SETUP_READ_FAILED,
      MAIL_PREVIEW_FAILED,
      CONNECT_WRONG_WORKSPACE,
      SORT_TRY_FAILED,
      connectIncompleteWords('GitHub'),
      setupReadPartialWords(1, 2),
    ]) {
      expect(sentence).not.toMatch(/\byou (entered|picked|chose|did)\b/i);
      expect(sentence).not.toMatch(/\bor\b.*\bcontact\b/i);
      expect(sentence).not.toMatch(/!/);
    }
  });
});
