/**
 * The widget's thread lifecycle (W-1, W-5): the composer's Enter key
 * sends and Shift+Enter adds a line, and the thread survives a reload or
 * a navigation — the conversation id rides in sessionStorage beside the
 * visitor token, so reopening the chat restores it instead of the empty
 * start screen.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { composerEnterSends } from '@design/patterns/chat-widget/ChatWidgetFrame';

const widgetSource = readFileSync(new URL('./WidgetChat.tsx', import.meta.url), 'utf8');
const frameSource = readFileSync(
  new URL('../../../design/system/patterns/chat-widget/ChatWidgetFrame.tsx', import.meta.url),
  'utf8',
);

describe('the composer keys (W-5)', () => {
  it('sends on Enter and adds a line on Shift+Enter', () => {
    expect(composerEnterSends('Enter', false)).toBe(true);
    expect(composerEnterSends('Enter', true)).toBe(false);
  });

  it('leaves every other key alone', () => {
    expect(composerEnterSends('Tab', false)).toBe(false);
    expect(composerEnterSends('a', false)).toBe(false);
    expect(composerEnterSends('Escape', true)).toBe(false);
  });

  it('wires the rule into the frame\u2019s composer, submitting the form on Enter', () => {
    // The frame owns the textarea; the policy is only honest if the
    // keydown handler is actually attached and submits through the form.
    expect(frameSource).toContain('onKeyDown={composerKeyDown}');
    expect(frameSource).toMatch(/composerEnterSends\(event\.key, event\.shiftKey\)/);
    expect(frameSource).toContain('requestSubmit()');
    expect(frameSource).toContain('event.preventDefault()');
  });
});

describe('the thread restore (W-1 restore, W-5 reload)', () => {
  it('keeps the conversation id in sessionStorage beside the visitor token', () => {
    expect(widgetSource).toContain("'pigeon-conversation-id'");
    expect(widgetSource).toContain("'pigeon-visitor-token'");
    // Both sends persist the id the moment the API names the thread.
    expect(widgetSource).toMatch(/rememberConversationId\(state\.conversationId\)/g);
  });

  it('restores the thread on mount through the messages API', () => {
    // The restore fetches the poll endpoint with the saved id and token.
    expect(widgetSource).toMatch(/rememberedConversationId\(\)/);
    expect(widgetSource).toContain('encodeURIComponent(saved)');
    // A thread the token does not own is forgotten, not retried forever.
    expect(widgetSource).toContain('sessionStorage.removeItem(CONVERSATION_ID_KEY)');
  });

  it('shows neither the start screen nor a bubble while restoring', () => {
    expect(widgetSource).toMatch(/phase === 'restoring' \? null : \(/);
  });

  it('seeds the last person reply during restore so the poll does not re-toast it (retest defect 5)', () => {
    // The dark 'Sent' toast re-appeared after a reload because the seen-reply
    // ref started empty; the restore must seed it before the poll can compare.
    expect(widgetSource).toContain('seedLastPersonReplyId(');
    // The seed happens in the restore path, not only on a fresh send.
    expect(widgetSource).toMatch(
      /rememberedConversationId\(\)[\s\S]{0,600}seedLastPersonReplyId\(/,
    );
  });
});
