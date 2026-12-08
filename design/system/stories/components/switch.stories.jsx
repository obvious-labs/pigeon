import { Switch } from '../../components/Switch';

export default {
  title: 'Components/Switch',
  tags: ['autodocs'],
  component: Switch,
  argTypes: {
    checked: { control: 'boolean' },
  },
};

export const On = {
  name: 'On',
  args: {
    checked: true,
    'aria-label': 'Tell everyone when the fix ships',
  },
};

export const Off = {
  name: 'Off',
  args: {
    checked: false,
    'aria-label': 'Tell everyone when the fix ships',
  },
};
