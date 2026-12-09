import { Toast } from '../../components/Toast';
import { Button } from '../../components/Button';

export default {
  title: 'Components/Toast',
  tags: ['autodocs'],
  component: Toast,
};

export const Sent = {
  name: 'Update sent',
  args: { children: 'Update sent to 41 people.' },
};

export const Undo = {
  name: 'Sent, with Undo',
  render: () => (
    <Toast
      line="Never promise a date for a fix."
      action={
        <Button size="sm" tone="quiet">
          Undo (5)
        </Button>
      }
    >
      Rule removed
    </Toast>
  ),
};

export const Failure = {
  name: 'A send that did not go through',
  render: () => (
    <Toast
      tone="failure"
      line="Pigeon will try again in a moment. Nothing was lost."
      action={
        <Button size="sm" tone="quiet">
          Retry
        </Button>
      }
    >
      Reply didn't send
    </Toast>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The failure variant draws the failure pill. It still announces politely; for a failure people must read and act on, use the failure Notice on the page.',
      },
    },
  },
};
