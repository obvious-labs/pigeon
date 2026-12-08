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
