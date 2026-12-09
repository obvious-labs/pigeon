import { PageBanner } from '../../../patterns/inbox/page-banner/PageBanner';
import { Button } from '../../../components/Button';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Page banner',
  component: PageBanner,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          "The banner row at the top of a page's content.",
          '',
          '**Rules.** Full width of the content column; one action at most. Draws the same .pg-banner root as the Banner component by design: the pattern is that banner sized for a page top.',
          '',
          '**Accessibility.** Announced as a status before the content.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Default = {
  name: 'Card added, with its action',
  render: () => (
    <PageBanner
      title="Card added"
      line="Visa ending 4242 is on file. Flock carries on after the trial, and the first payment is $145.00 on December 1."
    />
  ),
  parameters: {
    design: { prototype: 'billing.html#billing-card-added', size: '720x66', viewport: 1440 },
  },
};

export const Failure = {
  name: 'A failure at the top of a page',
  render: () => (
    <PageBanner
      tone="failure"
      title="Gmail disconnected"
      line="New mail waits in Gmail. Nothing is lost; reconnect by December 12, 9:00 AM to keep sorting."
      action={<Button>Reconnect</Button>}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The failure tone draws the failure tint and announces as an alert; one action, as every banner keeps.',
      },
    },
  },
};
