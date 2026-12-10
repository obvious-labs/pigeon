import { AmiChecked } from '../../../patterns/inbox/ami-checked/AmiChecked';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Ami checked',
  component: AmiChecked,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The evidence card of what Ami checked before drafting (W-22).',
          '',
          '**Rules.** One row per fact. The source is bold in a fixed column so every description starts on the same line and wrapped lines hang under the description column. A conversation with nothing checked draws no card at all.',
          '',
          '**Accessibility.** The label is drawn uppercase with text-transform, so screen readers still hear the sentence case; a linked fact names its source.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

const rows = [
  {
    source: 'Stripe',
    text: 'Two charges of $58.00 on Nov 3. The second is a retry of a payment that had already succeeded.',
  },
  {
    source: 'Notion',
    text: 'Refund policy page: duplicate charges are refunded in full, no approval needed under $200.',
  },
  {
    source: 'History',
    text: 'No earlier billing problems. Customer since March 2025.',
  },
];

export const Default = {
  name: 'Checked facts with their sources',
  render: () => (
    <div style={{ width: 580 }}>
      <AmiChecked title="What Ami checked" rows={rows} />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-draft', size: '580x228', viewport: 1440 },
  },
};

export const LinkedSource = {
  name: 'A fact linked to its source',
  render: () => (
    <div style={{ width: 580 }}>
      <AmiChecked
        title="What Ami checked"
        rows={[
          {
            source: 'Pigeon docs',
            text: 'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
            sourceUrl: 'https://github.com/obvious-labs/pigeon/tree/main/docs',
          },
          ...rows.slice(2),
        ]}
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-draft', size: '580x110', viewport: 1440 },
  },
};

export const Phone = {
  name: 'Phone checked facts',
  render: () => (
    <div style={{ width: 358 }}>
      <AmiChecked title="What Ami checked" rows={rows} />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-draft-phone', size: '358x228', viewport: 390 },
    viewport: { defaultViewport: 'ds390' },
  },
};
