import { Notice } from '../../components/Notice';

export default {
  title: 'Components/Notice',
  tags: ['autodocs'],
  component: Notice,
  argTypes: {
    role: { control: 'inline-radio', options: ['status', 'alert'] },
  },
};

export const Error = {
  name: 'Slack refused the connection',
  args: { role: 'status', children: 'Slack was not connected. Nothing was read.' },
};
