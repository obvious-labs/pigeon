import { Notice } from '../../components/Notice';

export default {
  title: 'Components/Notice',
  tags: ['autodocs'],
  component: Notice,
  argTypes: {
    tone: { control: 'inline-radio', options: ['failure'] },
    role: { control: 'inline-radio', options: ['status', 'alert'] },
  },
};

export const Error = {
  name: 'Slack refused the connection',
  args: { role: 'status', children: 'Slack was not connected. Nothing was read.' },
};

export const Failure = {
  name: 'A failure, on the failure tint',
  args: {
    tone: 'failure',
    children:
      "Gmail stopped sending new mail just now. No message was lost; reconnect and sorting picks up where it stopped.",
  },
  parameters: {
    docs: {
      description: {
        story:
          'The failure tone draws the failure tint and announces as an alert unless a role is passed.',
      },
    },
  },
};
