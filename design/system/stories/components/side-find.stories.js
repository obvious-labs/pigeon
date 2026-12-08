import { SideFind } from '../../components/SideFind';

export default {
  title: 'Components/SideFind',
  tags: ['autodocs'],
  component: SideFind,
  argTypes: {
    placeholder: { control: 'text' },
  },
};

const sidebarBackground = {
  background: 'var(--ink)',
  width: '264px',
  padding: 'var(--space-2)',
};

export const Default = {
  name: 'Default, at the top of the sidebar',
  args: { placeholder: 'Find' },
  render: (args) => (
    <div style={sidebarBackground}>
      <SideFind {...args} />
    </div>
  ),
};
