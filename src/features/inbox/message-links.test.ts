/**
 * Message-body linkification (the Dec 9 sweep, D-18): a URL in a message
 * segments into a link part (the renderer adds rel="noopener nofollow")
 * with trailing sentence punctuation kept out of the href.
 */
import { describe, expect, it } from 'vitest';

import { linkMessageBody } from './message-links';

describe('linkMessageBody (D-18)', () => {
  it('keeps a plain message whole', () => {
    expect(linkMessageBody('No links in here.')).toEqual([
      { text: 'No links in here.', url: null },
    ]);
  });

  it('segments a bare URL into a link part', () => {
    const parts = linkMessageBody('See https://trypigeon.app/docs for the guide');
    expect(parts).toEqual([
      { text: 'See ', url: null },
      { text: 'https://trypigeon.app/docs', url: 'https://trypigeon.app/docs' },
      { text: ' for the guide', url: null },
    ]);
  });

  it('keeps trailing sentence punctuation out of the href', () => {
    const parts = linkMessageBody('Try https://trypigeon.app/docs.');
    expect(parts).toEqual([
      { text: 'Try ', url: null },
      { text: 'https://trypigeon.app/docs', url: 'https://trypigeon.app/docs' },
      { text: '.', url: null },
    ]);
  });

  it('links every URL in the body, in order', () => {
    const parts = linkMessageBody('a https://x.test/1 b http://y.test/2 c');
    expect(parts.filter((part) => part.url !== null).map((part) => part.url)).toEqual([
      'https://x.test/1',
      'http://y.test/2',
    ]);
  });

  it('round-trips the body text', () => {
    const body = 'Visit https://trypigeon.app/pricing, or https://trypigeon.app/docs.';
    expect(
      linkMessageBody(body)
        .map((part) => part.text)
        .join(''),
    ).toBe(body);
  });
});
