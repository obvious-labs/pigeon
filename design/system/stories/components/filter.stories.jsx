import { Filter } from '../../components/Filter';

export default {
  title: 'Components/Filter',
  tags: ['autodocs'],
  component: Filter,
  argTypes: {
    pressed: { control: 'boolean' },
  },
};

export const Pressed = {
  name: 'Pressed, the current filter',
  args: { pressed: true, children: 'All' },
};

export const Unpressed = {
  name: 'Unpressed',
  args: { pressed: false, children: 'Needs you' },
};
