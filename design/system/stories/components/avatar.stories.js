import { Avatar } from '../../components/Avatar';

export default {
  title: 'Components/Avatar',
  tags: ['autodocs'],
  component: Avatar,
  argTypes: {
    size: { control: 'inline-radio', options: [28, 32, 44, 64] },
    fill: { control: 'color' },
    ink: { control: 'color' },
  },
};

export const Default = {
  name: 'Default, a person from their hash hue',
  args: { children: 'WC', fill: '#C9CFD9', ink: '#15171C', size: 32 },
};
