import { Email, EmailFact } from '../../../patterns/emails/email/Email';
import { Button } from '../../../components/Button';
import { Chip } from '../../../components/Chip';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Emails/Email',
  component: Email,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The envelope and card every Pigeon email is drawn in.',
          '',
          '**Rules.** Envelope header states From and To; the card holds the words.',
          '',
          '**Accessibility.** Heading first; links are real links.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const SignIn = {
  name: 'The sign-in email',
  render: () => (
    <Email
      title="Your sign-in link for Pigeon"
      foot="Pigeon, the shared support inbox for Bird Seed. You get this email because you're on Bird Seed's team."
    >
      <p>Press the button to sign in to Pigeon as wren.castellanos@birdseed.example.</p>
      <Button size="lg">Sign in to Pigeon</Button>
      <p className="em-small">The link works once, for 15 minutes.</p>
      <p className="em-small">If you didn't ask for this, ignore it.</p>
    </Email>
  ),
  parameters: {
    design: { prototype: 'emails.html#email-sign-in', size: '560x479', viewport: 1440 },
  },
};

export const Receipt = {
  name: 'A receipt',
  render: () => (
    <Email
      chip={<Chip tone="green">Paid</Chip>}
      title="Receipt for November 18"
      foot="Pigeon, the shared support inbox for Bird Seed. You get this email because you manage Bird Seed's billing."
    >
      <p>Thanks. Here is the receipt for Bird Seed's Flock plan.</p>
      <dl className="em-facts">
        <EmailFact term="Date" detail="November 18" />
        <EmailFact term="Workspace" detail="Bird Seed" />
        <EmailFact term="Plan" detail="Flock, 5 seats" />
        <EmailFact term="Each seat" detail="$29.00 a month" />
        <EmailFact term="Paid with" detail="Visa ending 4242" />
        <EmailFact term="Status" detail="Paid" />
        <div className="em-total">
          <dt>Total</dt>
          <dd>$145.00</dd>
        </div>
      </dl>
      <Button size="lg">Download receipt</Button>
      <p className="em-small">Every receipt is also in Billing. The next payment is $145.00 on December 18.</p>
    </Email>
  ),
  parameters: {
    design: { prototype: 'emails.html#email-receipt', size: '560x814', viewport: 1440 },
  },
};
