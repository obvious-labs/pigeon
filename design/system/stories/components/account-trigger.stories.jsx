import { AccountTrigger } from '../../components/AccountTrigger';

export default {
  title: 'Components/AccountTrigger',
  tags: ['autodocs'],
  component: AccountTrigger,
  argTypes: {
    expanded: { control: 'boolean' },
    name: { control: 'text' },
    subtitle: { control: 'text' },
    initials: { control: 'text' },
  },
};

const sidebarBackground = {
  background: 'var(--ink)',
  width: '264px',
  padding: 'var(--space-2) 0',
};

export const Default = {
  name: 'Default, at the foot of the sidebar',
  args: {
    name: 'Wren Castellanos',
    subtitle: 'Head of customers',
    initials: 'WC',
    fill: '#C9CFD9',
    ink: '#15171C',
    expanded: false,
  },
  render: (args) => (
    <div style={sidebarBackground}>
      <AccountTrigger {...args} />
    </div>
  ),
};
