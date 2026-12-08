import { Chip } from '../../components/Chip';

export default {
  title: 'Components/Chip',
  tags: ['autodocs'],
  component: Chip,
  argTypes: {
    tone: { control: 'inline-radio', options: ['neutral', 'violet', 'green', 'solid'] },
    children: { control: 'text' },
  },
};

export const Neutral = {
  name: 'Neutral',
  args: { tone: 'neutral', children: 'Sent by Ami' },
};

export const Violet = {
  name: 'Violet, Ami is waiting for a person',
  args: { tone: 'violet', children: 'Ami drafted' },
};

export const Green = {
  name: 'Green, sent alone',
  args: { tone: 'green', children: 'Sent by Ami' },
};

export const Solid = {
  name: 'Solid, handed to a person',
  args: { tone: 'solid', children: 'Needs you' },
};
