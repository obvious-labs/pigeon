import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { renderEmail } from './render';
import {
  pigeonSender,
  PaymentFailedEmail,
  ReceiptEmail,
  SignInEmail,
  TrialEndingEmail,
  InviteEmail,
} from './pigeon';

/**
 * Every assertion quotes the emails prototype (design/prototypes/emails.html)
 * word for word: the words are the acceptance bar (Q-10), so the tests pin
 * them exactly, including punctuation.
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

describe('the sign-in email (W-1)', () => {
  it('matches the prototype word for word', async () => {
    const { html, text } = await renderEmail(
      createElement(SignInEmail, {
        address: 'wren.castellanos@birdseed.example',
        signInUrl: 'https://pigeon.test/si',
        workspaceName: 'Bird Seed',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Your sign-in link for Pigeon');
    expect(words).toContain(
      'Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.',
    );
    expect(words).toContain('Sign in to Pigeon');
    expect(words).toContain('The link works once, for 15 minutes.');
    expect(words).toContain("If you didn't ask for this, ignore it.");
    expect(words).toContain(
      "Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team.",
    );
    expect(text).toContain('Your sign-in link for Pigeon');
    expect(text).toContain(
      'Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.',
    );
  });

  it('greets a different workspace by its own name, never the demo seed', async () => {
    const { html } = await renderEmail(
      createElement(SignInEmail, {
        address: 'nell@fieldnote.example',
        signInUrl: 'https://pigeon.test/si',
        workspaceName: 'Fieldnote Studio',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain(
      "Pigeon, the shared support inbox for Fieldnote Studio. You get this email because you're on Fieldnote Studio's team.",
    );
    expect(words).not.toContain('Bird Seed');
  });

  it('greets no team when the person has no workspace yet (first run)', async () => {
    const { html } = await renderEmail(
      createElement(SignInEmail, {
        address: 'founder@newco.example',
        signInUrl: 'https://pigeon.test/si',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain(
      'Pigeon, the shared support inbox. You get this email because you asked for a sign-in link.',
    );
    expect(words).not.toContain('Bird Seed');
    expect(words).not.toContain("'s team.");
  });
});

describe('the invite email (W-61, W-79)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(InviteEmail, {
        inviterName: 'Wren Castellanos',
        inviterRole: 'Head of customers',
        workspaceName: 'Bird Seed',
        inviteUrl: 'https://pigeon.test/invite',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Join Bird Seed on Pigeon');
    expect(words).toContain(
      "Wren Castellanos, Head of customers at Bird Seed, invited you to answer Bird Seed's customers with the team.",
    );
    expect(words).toContain("Press the button and you're in. There's nothing to set up.");
    expect(words).toContain('Join Bird Seed');
    expect(words).toContain(
      "If you weren't expecting this, ignore it. Nothing happens until you press the button.",
    );
    expect(words).toContain(
      'Pigeon, the shared support inbox Bird Seed uses. You get this email because Wren Castellanos invited you.',
    );
  });

  it('refuses to render without the inviter’s name — a blank once drew “ invited you to…” (W-79)', async () => {
    await expect(
      renderEmail(
        createElement(InviteEmail, {
          inviterName: '',
          inviterRole: 'Head of customers',
          workspaceName: 'Bird Seed',
          inviteUrl: 'https://pigeon.test/invite',
        }),
      ),
    ).rejects.toThrow(/inviter/);
  });

  it('refuses to render without the workspace name — a blank would draw "Join  on Pigeon" (W-79)', async () => {
    await expect(
      renderEmail(
        createElement(InviteEmail, {
          inviterName: 'Wren Castellanos',
          inviterRole: 'Head of customers',
          workspaceName: '',
          inviteUrl: 'https://pigeon.test/invite',
        }),
      ),
    ).rejects.toThrow(/workspace/);
  });
});

describe('the trial-ending email (W-71)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(TrialEndingEmail, {
        workspaceName: 'Bird Seed',
        planName: 'Flock',
        seats: 5,
        monthlyPrice: '$145.00',
        endDate: 'December 1',
        firstPaymentDate: 'December 1',
        addCardUrl: 'https://pigeon.test/card',
      }),
    );
    const words = stripTags(html);
    expect(words).toContain('Your Flock trial ends on December 1');
    expect(words).toContain(
      "Bird Seed's Flock trial ends in three days, on December 1, and there's no card on file yet.",
    );
    expect(words).toContain(
      'Add a card to keep Flock: $145.00 a month for 5 seats, with the first payment on December 1. Nothing is charged before then.',
    );
    expect(words).toContain(
      'If no card is added, Bird Seed goes back to Fledgling on December 1. Nothing is deleted and no message is lost. Everyone can still read everything, and two seats can reply: you and the person who joined first.',
    );
    expect(words).toContain('Add a card');
  });
});

describe('the payment-failed email (W-74)', () => {
  it('matches the prototype word for word', async () => {
    const { html } = await renderEmail(
      createElement(PaymentFailedEmail, {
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
    );
    const words = stripTags(html);
    expect(words).toContain("Your last payment didn't go through.");
    expect(words).toContain(
      "We couldn't take $145.00 for Bird Seed's Flock plan from the Visa ending 4242 on November 18.",
    );
    expect(words).toContain(
      'Pigeon keeps working while we try the payment again for 14 days, until December 2. The next try is on November 25.',
    );
    expect(words).toContain(
      "Update the card and we'll try again straight away. If it still hasn't gone through by December 2, Bird Seed moves to Fledgling. Nothing is deleted.",
    );
    expect(words).toContain('Update card');
  });
});

describe('the receipt email (W-73)', () => {
  it('matches the prototype word for word', async () => {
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
    const words = stripTags(html);
    expect(words).toContain('Receipt for November 18');
    expect(words).toContain("Thanks. Here is the receipt for Bird Seed's Flock plan.");
    // The receipt's facts rows, in the prototype's order.
    expect(words).toContain('Date November 18');
    expect(words).toContain('Workspace Bird Seed');
    expect(words).toContain('Plan Flock, 5 seats');
    expect(words).toContain('Each seat $29.00 a month');
    expect(words).toContain('Paid with Visa ending 4242');
    expect(words).toContain('Status Paid');
    expect(words).toContain('Total $145.00');
    expect(words).toContain('Download receipt');
    expect(words).toContain(
      'Every receipt is also in Billing. The next payment is $145.00 on December 18.',
    );
    expect(words).toContain(
      "Pigeon, the shared support inbox for Bird Seed. You get this email because you manage Bird Seed's billing.",
    );
  });
});

describe('sender identity (Q-10, DB-1)', () => {
  it('sends Pigeon mail from the env-sourced sender, hosted address by default', () => {
    expect(pigeonSender()).toBe('Pigeon <hello@trypigeon.app>');
  });
});
