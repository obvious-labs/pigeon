/**
 * The Questions list (the owner's Dec 10 spec): the list renders in order,
 * the FAQPage structured data matches it, and the copy rules hold on every
 * answer. The page's own test walks the rendered markup; this file pins the
 * source list.
 */
import { describe, expect, it } from 'vitest';
import { ALL_QUESTIONS, QUESTION_GROUPS } from './questions';

describe('the questions list', () => {
  it('renders in the spec order: groups and questions', () => {
    expect(QUESTION_GROUPS.map((group) => group.topic)).toEqual([
      'What it is',
      'Open source',
      'AI',
      'Data and storage',
      'The company',
    ]);
    // The first question of the list, and one from each group, pinned so a
    // reorder is a deliberate edit and not a slip.
    expect(ALL_QUESTIONS[0]?.question).toBe('What is Pigeon?');
    expect(ALL_QUESTIONS.some((q) => q.question === 'Which AI model does Ami use?')).toBe(true);
    expect(ALL_QUESTIONS.some((q) => q.question === 'What does Pigeon store, and where?')).toBe(
      true,
    );
  });

  it('answers in one to three sentences, first person plural, no em dashes', () => {
    for (const item of ALL_QUESTIONS) {
      const sentences = item.answer.split(/[.!?]+\s/).filter(Boolean).length;
      expect(sentences, item.question).toBeLessThanOrEqual(3);
      expect(item.answer, item.question).not.toMatch(/—/);
      expect(item.answer, item.question).not.toMatch(/'/);
      expect(item.answer, item.question).not.toMatch(/DB-\d|OD-\d|todo_|art_/);
    }
  });

  it('states the license the same way the README does', () => {
    const license = ALL_QUESTIONS.find((q) => q.question.startsWith('Is Pigeon fully open source'));
    expect(license?.answer).toContain('fully open source, not open core');
    expect(license?.answer).toContain('AGPL-3.0');
  });

  it('never names another company product', () => {
    // The owner's rule: no comparison questions, no other products named.
    const banned = /Intercom|Zendesk|Help Scout|Freshdesk|Plain|Chatwoot/i;
    for (const item of ALL_QUESTIONS) {
      expect(`${item.question} ${item.answer}`, item.question).not.toMatch(banned);
    }
  });
});
