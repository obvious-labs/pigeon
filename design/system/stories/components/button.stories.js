import { Button } from '../../components/Button';

export default {
  title: 'Components/Button',
  tags: ['autodocs'],
  component: Button,
  argTypes: {
    tone: { control: 'inline-radio', options: ['primary', 'secondary', 'quiet'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    disabled: { control: 'boolean' },
    onClick: { control: false },
    children: { control: 'text' },
  },
};

export const Filled = {
  name: "Filled, the screen's one primary action",
  args: { tone: 'primary', size: 'md', children: 'Done' },
};

export const Secondary = {
  name: 'Secondary',
  args: { tone: 'secondary', size: 'md', children: 'Mark done' },
};

export const Quiet = {
  name: 'Quiet, inside a card',
  args: { tone: 'quiet', size: 'md', children: 'Remove' },
};

export const Large = {
  name: 'Large, for auth forms',
  args: { tone: 'primary', size: 'lg', children: 'Continue with Google' },
};

export const Small = {
  name: 'Small, in a card row',
  args: { tone: 'secondary', size: 'sm', children: 'Draft' },
};

export const Busy = {
  name: 'Busy, progress on the button itself',
  args: { tone: 'primary', size: 'md', busy: true, children: 'Send reply' },
  parameters: {
    docs: {
      description: {
        story:
          'busy renders a spinner, disables the button and sets aria-busy while the label stays the same.',
      },
    },
  },
};
