import type { Meta, StoryObj } from '@storybook/react';
import { Steps, type StepItem } from '../../../patterns/flocks/steps/Steps';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Flocks/Steps',
  component: Steps,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The timeline of what happened in a flock.',
          '',
          '**Rules.** Each step: when, then what, shortest first.',
          '',
          '**Accessibility.** An ordered list; the current step carries aria-current="step" and the times are read as words.',
        ].join('\n'),
      },
    },
  },
} satisfies Meta<typeof Steps>;

export default meta;

const flockSteps: StepItem[] = [
  { title: 'Reported', detail: 'Mon. First 3 messages matched by Ami.', state: 'done' },
  { title: 'Linked', detail: 'Mon. Issue opened by Wren from the flock.', state: 'done' },
  {
    title: 'Fix in review',
    detail: 'Wed. GitHub pull request #482, reviewer Ingrid.',
    state: 'current',
  },
  { title: 'Shipped', detail: 'Not yet.', state: 'next' },
];

export const Default: StoryObj = {
  name: 'A flock timeline',
  render: () => (
    <div style={{ width: 299, background: 'var(--ground)' }}>
      <Steps steps={flockSteps} />
    </div>
  ),
  parameters: {
    design: { prototype: 'flock.html#flock', size: '299x245', viewport: 1440 },
  },
};
