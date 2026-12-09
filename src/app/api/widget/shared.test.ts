/**
 * The widget routes' shared body parser (OD4-09): one schema per route, a
 * malformed body rejected before any domain call runs. Unit-level — the
 * routes themselves are covered by the preview walk.
 */
import { describe, expect, it } from 'vitest';

import { parseWidgetBody } from './shared';

describe('parseWidgetBody (OD4-09)', () => {
  it('parses a messages body, trimming the text', () => {
    expect(parseWidgetBody('messages', { visitorToken: 'v1', text: '  hi  ' })).toEqual({
      kind: 'messages',
      visitorToken: 'v1',
      text: 'hi',
    });
  });

  it('parses a handoff body with its conversation id', () => {
    expect(parseWidgetBody('handoff', { visitorToken: 'v1', conversationId: 'c1' })).toEqual({
      kind: 'handoff',
      visitorToken: 'v1',
      conversationId: 'c1',
    });
  });

  it('parses a fallback body with its conversation id', () => {
    expect(parseWidgetBody('fallback', { visitorToken: 'v1', conversationId: 'c1' })).toEqual({
      kind: 'fallback',
      visitorToken: 'v1',
      conversationId: 'c1',
    });
  });

  it('parses an email body, trimming the address', () => {
    expect(
      parseWidgetBody('email', {
        visitorToken: 'v1',
        conversationId: 'c1',
        email: ' wren@example.com ',
      }),
    ).toEqual({
      kind: 'email',
      visitorToken: 'v1',
      conversationId: 'c1',
      email: 'wren@example.com',
    });
  });

  it.each([
    ['not JSON-parsable at the route', 'a string'],
    ['missing the visitor token', { text: 'hi' }],
    ['an empty visitor token', { visitorToken: '', text: 'hi' }],
    ['a non-string field', { visitorToken: 7, text: 'hi' }],
    ['an empty message', { visitorToken: 'v1', text: '   ' }],
    ['a messages body missing its text', { visitorToken: 'v1' }],
  ])('rejects a messages body with %s', (_what, body) => {
    expect(parseWidgetBody('messages', body)).toBeNull();
  });

  it('parses a handoff body without a conversation id (the empty-state handoff, C-8)', () => {
    expect(parseWidgetBody('handoff', { visitorToken: 'v1' })).toEqual({
      kind: 'handoff',
      visitorToken: 'v1',
      conversationId: undefined,
    });
  });

  it('rejects a fallback body without its conversation id (fallback falls back from a thread)', () => {
    expect(parseWidgetBody('fallback', { visitorToken: 'v1' })).toBeNull();
  });

  it.each([
    ['an address with no domain dot', 'wren@example'],
    ['an address with no local part', '@example.com'],
    ['a non-string email', 42],
    ['a missing email', undefined],
  ])('rejects an email body with %s', (_what, email) => {
    expect(
      parseWidgetBody('email', { visitorToken: 'v1', conversationId: 'c1', email }),
    ).toBeNull();
  });

  it('rejects an array body (the cast the routes used to trust)', () => {
    expect(parseWidgetBody('messages', ['hi'])).toBeNull();
  });
});
