import { Mascot } from '../../components/Mascot';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Components/Mascot',
  tags: ['autodocs'],
  component: Mascot,
  argTypes: {
    variant: { control: 'inline-radio', options: ['perched', 'badge'] },
    width: { control: 'number' },
    height: { control: 'number' },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'Ami, the Pigeon mascot — the library’s illustration art.',
          '',
          '**Rules.** Use it where a prototype draws Ami; never copy the hex art into app code.',
          '',
          '**Accessibility.** The perched variant is role="img" with the label "Ami, the Pigeon mascot"; the badge is decorative (aria-hidden) exactly where the prototype draws it.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

const railFrame = {
  width: 320,
  background: 'var(--violet-wash)',
  padding: '16px',
};

export const Perched = {
  name: 'Perched, in the onboarding rail',
  args: {},
  render: (args) => (
    <div style={railFrame}>
      <Mascot {...args} />
    </div>
  ),
};

export const Badge = {
  name: 'Badge, in the Ami page header',
  args: { variant: 'badge', className: 'ds-mascot-badge-demo' },
  render: (args) => (
    <div style={{ display: 'inline-flex' }}>
      <Mascot {...args} />
    </div>
  ),
};
