import { Sheet } from '../../components/Sheet';
import { MenuItem } from '../../components/Menu';

export default {
  title: 'Components/Sheet',
  tags: ['autodocs'],
  component: Sheet,
  argTypes: {
    position: { control: 'inline-radio', options: ['bottom', 'top'] },
  },
};

export const Snooze = {
  name: 'Snooze choices',
  parameters: { viewport: { defaultViewport: 'ds390' } },
  render: () => (
    <Sheet title="Snooze until" position="top" onClose={() => {}}>
      <MenuItem onClick={() => {}}>Later today</MenuItem>
      <MenuItem onClick={() => {}}>Tomorrow morning</MenuItem>
      <MenuItem onClick={() => {}}>Next Monday</MenuItem>
    </Sheet>
  ),
};
