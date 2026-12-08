import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { renderEmail } from './render';
import {
  AmiReplyEmail,
  ChatReplyEmail,
  FlockUpdateEmail,
  HoldingReplyEmail,
  PersonReplyEmail,
  ReturnFlightEmail,
  type QuotedMessage,
} from './customer';

/**
 * Every assertion quotes the emails prototype (design/prototypes/emails.html)
 * word for word. The letters are props (Q-9: Ami writes from the customer's
 * own facts), so the prototype's exact words arrive as the fixtures here.
 */

function stripTags(html: string): string {
  return (
    html
      .replace(/<style[\s\S]*?<\/style>/g, '')
      // React Email separates adjacent text nodes with comments; dropping
      // them (not spacing them) keeps "Bird Seed" + "'s" one word.
      .replace(/<!--[^>]*-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      // The Preview renders with zero-width and direction-mark characters.
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/&#x27;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const nellQuote: QuotedMessage = {
  who: 'Nell Abara',
  when: 'November 17 at 9:14 AM',
  body: 'Hi, we are weighing renewal options and need to see the contract terms before Friday.',
};

const amiQuote: QuotedMessage = {
  who: 'Ami at Bird Seed',
  when: 'November 17 at 9:15 AM',
  body: 'Hi Nell, thanks for the quick reply.',
};

describe('Ami reply (C-2, W-24)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(AmiReplyEmail, {
        firstName: 'Nell',
        body: "thanks for the quick reply. I checked with Wren, and the Flock plan's contract terms are: month to month after the first year, cancel any time, and the per-seat price holds as long as you keep the seats you have. I have attached the agreement Wren sent in September. If anything in it is unclear, I can walk you through it.",
        workspaceName: 'Bird Seed',
        subject: 'Re: Contract terms before renewal',
        quoted: nellQuote,
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell, thanks for the quick reply.');
    expect(words).toContain(
      "Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.",
    );
    expect(words).toContain('Nell Abara');
    expect(words).toContain('November 17 at 9:14 AM');
    expect(words).toContain(
      'Hi, we are weighing renewal options and need to see the contract terms before Friday.',
    );
  });
});

describe('holding reply (C-4)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(HoldingReplyEmail, {
        firstName: 'Nell',
        body: "thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Priya Shah with everything you've said. You'll hear from her today.",
        workspaceName: 'Bird Seed',
        subject: 'Re: Contract terms before renewal',
        quoted: nellQuote,
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell, thanks for raising this ahead of the renewal.');
    expect(words).toContain(
      "so I've passed this to Priya Shah with everything you've said. You'll hear from her today.",
    );
    expect(words).toContain(
      "Written by Ami, Bird Seed's AI agent. Reply to this email and a person on our team will read it.",
    );
  });
});

describe('person reply (C-5)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(PersonReplyEmail, {
        firstName: 'Nell',
        paragraphs: [
          'Thanks for your patience. I have attached the signed agreement, and the short version is: month to month after the first year, cancel any time, and the per-seat price holds as long as you keep the seats you have.',
          'If you would like, I can walk you and Tomas through the terms on a call this week.',
        ],
        signOff: 'Priya',
        title: 'Head of customers, Bird Seed',
        workspaceName: 'Bird Seed',
        subject: 'Re: Contract terms before renewal',
        quoted: [nellQuote, amiQuote],
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell,');
    expect(words).toContain('Thanks for your patience.');
    expect(words).toContain('month to month after the first year, cancel any time');
    expect(words).toContain('I can walk you and Tomas through the terms on a call this week.');
    expect(words).toContain('Priya');
    expect(words).toContain('Head of customers, Bird Seed');
    expect(words).toContain('Ami at Bird Seed');
  });
});

describe('chat reply (C-9)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(ChatReplyEmail, {
        firstName: 'Nell',
        paragraphs: [
          'Thanks for chatting with us today. Here is the answer to your question about exporting your conversations, as promised.',
        ],
        signOff: 'Ami',
        title: 'Bird Seed support',
        note: "You left this address in the chat on Bird Seed's help page, so the answer came here. Reply to this email to keep talking.",
        subject: 'Your chat with Bird Seed',
        quoted: nellQuote,
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell,');
    expect(words).toContain(
      'Here is the answer to your question about exporting your conversations',
    );
    expect(words).toContain(
      "You left this address in the chat on Bird Seed's help page, so the answer came here. Reply to this email to keep talking.",
    );
  });
});

describe('flock update (K-9)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(FlockUpdateEmail, {
        firstName: 'Nell',
        paragraphs: [
          'Quick update on the export button you reported: it is fixed. The export now includes every message in the conversation, not just the visible ones.',
        ],
        signOff: 'Wren',
        title: 'Bird Seed support',
        note: "You're getting this because you reported the export button in October.",
        subject: 'Re: Export button',
        quoted: nellQuote,
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell,');
    expect(words).toContain('Quick update on the export button you reported: it is fixed.');
    expect(words).toContain(
      "You're getting this because you reported the export button in October.",
    );
  });
});

describe('Return flight note (K-9)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(ReturnFlightEmail, {
        firstName: 'Nell',
        paragraphs: [
          'In October you told us the export button only saved the visible messages. That is fixed now.',
        ],
        closing: 'Thanks for telling us.',
        attribution: 'Wren Castellanos sent this note to everyone who reported the export button.',
        subject: 'The export button is fixed',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Hi Nell,');
    expect(words).toContain(
      'In October you told us the export button only saved the visible messages.',
    );
    expect(words).toContain('Thanks for telling us.');
    expect(words).toContain(
      'Wren Castellanos sent this note to everyone who reported the export button.',
    );
  });
});
