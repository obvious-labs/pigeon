import { Spinner } from '../../components/Spinner';

export default {
  title: 'Components/Spinner',
  tags: ['autodocs'],
  component: Spinner,
  argTypes: {
    size: { control: { type: 'number', min: 12, max: 48 } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The indeterminate progress ring: the violet arc on the quiet line track.',
          '',
          '**Rules.** For a long wait, pair it with Skeletons — the AmiWaiting pattern does. Keep the label concrete ("Ami is working"), not "Loading".',
          '',
          '**Accessibility.** role="status" announces the label; the ring is aria-hidden.',
        ].join('\n'),
      },
    },
  },
};

const swatch = { display: 'inline-flex', alignItems: 'center', gap: '12px', padding: '16px' };

export const Inline = {
  name: 'Inline with text',
  render: () => (
    <div style={{ ...swatch, background: 'var(--surface)', color: 'var(--ink)', fontSize: '14px' }}>
      <Spinner label="Ami is working" />
      <span>Ami is working</span>
    </div>
  ),
};

export const Alone = {
  name: 'Standalone',
  args: { size: 28, label: 'Fetching the invoices' },
  render: (args) => (
    <div style={{ ...swatch, background: 'var(--surface)' }}>
      <Spinner {...args} />
    </div>
  ),
};
