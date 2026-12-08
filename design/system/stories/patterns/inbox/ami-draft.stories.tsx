import { AmiDraft } from '../../../patterns/inbox/ami-draft/AmiDraft';
import { Button } from '../../../components/Button';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Ami draft',
  component: AmiDraft,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'A reply Ami drafted, waiting for approval.',
          '',
          '**Rules.** Shows the confidence and the source; Approve and send is the one filled button.',
          '',
          '**Accessibility.** The confidence is in words, not color alone.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

const draft = {
  status: 'Billing is set to Ask first',
  body: "Hi Nell, you're right, and I'm sorry about that. A payment retry on November 3rd charged your card a second time even though the first had gone through. I've refunded the duplicate $58.00, and it should reach your card in 3 to 5 business days. Nothing else on your account has changed.",
  approve: 'Also refund $58.00 in Stripe when this sends',
  approveChecked: true,
  actions: (
    <>
      <Button>Approve and send</Button>
      <Button tone="secondary">Edit draft</Button>
      <Button tone="quiet">Take it from here</Button>
    </>
  ),
};

export const Default = {
  name: 'A draft with its confidence',
  render: () => (
    <div style={{ width: 580 }}>
      <AmiDraft {...draft} />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-draft', size: '580x291', viewport: 1440 },
  },
};

export const Phone = {
  name: 'Phone draft',
  render: () => (
    <div style={{ width: 358 }}>
      <AmiDraft {...draft} />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-draft-phone', size: '358x377', viewport: 390 },
    viewport: { defaultViewport: 'ds390' },
  },
};
