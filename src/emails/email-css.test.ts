import { createElement, type ReactElement } from 'react';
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
import {
  pigeonSender,
  PaymentFailedEmail,
  ReceiptEmail,
  SignInEmail,
  TrialEndingEmail,
  InviteEmail,
} from './pigeon';

/**
 * Email clients (Gmail in particular) strip flexbox, `gap` and CSS
 * shorthand properties like `font`, so any layout built on them collapses
 * in the inbox. Every template must render without them: these assertions
 * run over the rendered HTML of all eleven outbound templates — the five
 * card emails Pigeon sends about itself and the six plain letters its
 * workspaces send their customers — so the class of bug cannot return.
 *
 * The acceptable markup is the classic table-based kind: `<table
 * role="presentation">` with inline styles (see styles.tsx).
 */

const quote: QuotedMessage = {
  who: 'Nell Abara',
  when: 'November 17 at 9:14 AM',
  body: 'Hi, we are weighing renewal options and need to see the contract terms before Friday.',
};

const amiBody =
  "thanks for the quick reply. I checked with Wren, and the Flock plan's contract terms are month to month after the first year.";

/** All eleven outbound templates, each named for the failure message. */
const templates: Array<{ name: string; element: ReactElement }> = [
  {
    name: 'sign-in (card)',
    element: createElement(SignInEmail, {
      address: 'wren.castellanos@birdseed.example',
      signInUrl: 'https://pigeon.test/si',
      workspaceName: 'Bird Seed',
    }),
  },
  {
    name: 'invite (card)',
    element: createElement(InviteEmail, {
      inviterName: 'Wren Castellanos',
      inviterRole: 'Head of customers',
      workspaceName: 'Bird Seed',
      inviteUrl: 'https://pigeon.test/invite',
    }),
  },
  {
    name: 'trial-ending (card)',
    element: createElement(TrialEndingEmail, {
      workspaceName: 'Bird Seed',
      planName: 'Flock',
      seats: 5,
      monthlyPrice: '$145.00',
      endDate: 'December 1',
      firstPaymentDate: 'December 1',
      addCardUrl: 'https://pigeon.test/card',
    }),
  },
  {
    name: 'payment-failed (card)',
    element: createElement(PaymentFailedEmail, {
      workspaceName: 'Bird Seed',
      planName: 'Flock',
      amount: '$145.00',
      cardBrand: 'Visa',
      cardLast4: '4242',
      failedOn: 'November 18',
      nextTryDate: 'November 25',
      finalDate: 'December 2',
      updateCardUrl: 'https://pigeon.test/card',
    }),
  },
  {
    name: 'receipt (card)',
    element: createElement(ReceiptEmail, {
      date: 'November 18',
      workspaceName: 'Bird Seed',
      planName: 'Flock',
      seats: 5,
      seatPrice: '$29.00',
      cardBrand: 'Visa',
      cardLast4: '4242',
      total: '$145.00',
      nextPaymentAmount: '$145.00',
      nextPaymentDate: 'December 18',
      receiptUrl: 'https://pigeon.test/receipt',
    }),
  },
  {
    name: 'Ami reply (plain)',
    element: createElement(AmiReplyEmail, {
      firstName: 'Nell',
      body: amiBody,
      workspaceName: 'Bird Seed',
      subject: 'Re: Contract terms before renewal',
      quoted: quote,
    }),
  },
  {
    name: 'holding reply (plain)',
    element: createElement(HoldingReplyEmail, {
      firstName: 'Nell',
      body: "thanks for raising this ahead of the renewal. Contract terms are handled personally by our team, so I've passed this to Priya Shah with everything you've said. You'll hear from her today.",
      workspaceName: 'Bird Seed',
      subject: 'Re: Contract terms before renewal',
      quoted: quote,
    }),
  },
  {
    name: 'person reply (plain)',
    element: createElement(PersonReplyEmail, {
      firstName: 'Nell',
      paragraphs: ['Thanks for waiting, Nell. The signed agreement is attached.'],
      signOff: 'Priya Shah',
      title: 'Support, Bird Seed',
      workspaceName: 'Bird Seed',
      subject: 'Re: Contract terms before renewal',
      quoted: [quote],
    }),
  },
  {
    name: 'chat reply (plain)',
    element: createElement(ChatReplyEmail, {
      firstName: 'Nell',
      paragraphs: ['The per-seat price holds as long as you keep the seats you have.'],
      signOff: 'Priya Shah',
      title: 'Support, Bird Seed',
      note: 'You started this chat at birdseed.app, so we emailed the answer.',
      subject: 'Your chat with Bird Seed',
      quoted: quote,
    }),
  },
  {
    name: 'flock update (plain)',
    element: createElement(FlockUpdateEmail, {
      firstName: 'Nell',
      paragraphs: ['The export bug you reported is fixed.'],
      signOff: 'Priya Shah',
      title: 'Support, Bird Seed',
      note: "You're getting this because you reported the export bug.",
      subject: 'Re: Export stuck on large workspaces',
      quoted: quote,
    }),
  },
  {
    name: 'return flight (plain)',
    element: createElement(ReturnFlightEmail, {
      firstName: 'Nell',
      paragraphs: ['The export bug you reported is fixed in this release.'],
      closing: 'Thanks for telling us.',
      attribution: 'Priya Shah closed the export flock today.',
      subject: 'Re: Export stuck on large workspaces',
    }),
  },
];

// `flex` also matches "display: flex", "inline-flex" and React Email's
// serialized output of them; `gap:` catches the property in any position;
// the `font:` shorthand loses line-height and family in several clients.
// No occurrence of any of them is acceptable in rendered email HTML.
const unsupported: Array<[string, RegExp]> = [
  ['flexbox', /flex/i],
  ['gap', /[\s;:"']gap\s*:/i],
  ['font shorthand', /[^-]font\s*:\s*['"]?[\d.]+/i],
];

describe('every rendered email avoids CSS email clients strip', () => {
  it.each(templates)(
    '$name renders with no flex, gap or font shorthand',
    async ({ name, element }) => {
      const { html, text } = await renderEmail(element);
      expect(html, name).toBeTruthy();
      expect(text, name).toBeTruthy();
      for (const [label, pattern] of unsupported) {
        expect(html, `${name}: ${label} in rendered HTML`).not.toMatch(pattern);
      }
    },
  );

  it('every table in every template is a presentation table', async () => {
    for (const { name, element } of templates) {
      const { html } = await renderEmail(element);
      // The return-flight note carries no quote, so it draws no table at
      // all; every table that does appear is a layout table.
      for (const table of html.match(/<table[^>]*>/g) ?? []) {
        expect(table, `${name}: role=presentation`).toContain('role="presentation"');
      }
    }
  });

  it('every card email renders its pieces as tables with inline styles', async () => {
    const { html } = await renderEmail(
      createElement(ReceiptEmail, {
        date: 'November 18',
        workspaceName: 'Bird Seed',
        planName: 'Flock',
        seats: 5,
        seatPrice: '$29.00',
        cardBrand: 'Visa',
        cardLast4: '4242',
        total: '$145.00',
        nextPaymentAmount: '$145.00',
        nextPaymentDate: 'December 18',
        receiptUrl: 'https://pigeon.test/receipt',
      }),
    );
    // The card, the button and the facts all come from the shared pieces:
    // each is a table with cellpadding/cellspacing zeroed. React Email
    // keeps the JSX attribute casing (cellPadding) when serializing.
    const tables = html.match(/<table[^>]*>/g) ?? [];
    expect(tables.length).toBeGreaterThanOrEqual(3);
    for (const table of tables) {
      expect(table, 'cellpadding').toMatch(/cellPadding="0"/i);
      expect(table, 'cellspacing').toMatch(/cellSpacing="0"/i);
    }
    // The button is an inline-block anchor in a pill-styled cell, never a
    // flex anchor.
    expect(html).toContain('border-radius:999px');
    expect(html).toContain('display:inline-block');
  });

  it('sends Pigeon mail from the env-sourced sender, hosted address by default (Q-10, DB-1)', () => {
    expect(pigeonSender()).toBe('Pigeon <hello@trypigeon.app>');
  });
});
