import { Marker } from '../../components/Marker';

export default {
  title: 'Components/Marker',
  tags: ['autodocs'],
  component: Marker,
  argTypes: {
    kind: {
      control: 'inline-radio',
      options: [
        'bug',
        'billing',
        'how-to',
        'feature-request',
        'urgent',
        'needs-a-human',
        'kind-words',
        'shooed',
        'custom',
      ],
    },
  },
};

const swatch = { display: 'inline-flex', alignItems: 'center', padding: '16px' };

export const OnInk = {
  name: 'In the sidebar, on ink',
  args: { kind: 'bug' },
  render: (args) => (
    <div className="pg-on-ink" style={{ ...swatch, background: 'var(--ink)' }}>
      <Marker {...args} />
    </div>
  ),
};

export const OnRow = {
  name: 'On a conversation row',
  args: { kind: 'bug' },
  render: (args) => (
    <div style={{ ...swatch, background: 'var(--surface)' }}>
      <Marker {...args} />
    </div>
  ),
};
