import { SideItem } from '../../components/SideItem';
import { Marker } from '../../components/Marker';

export default {
  title: 'Components/SideItem',
  tags: ['autodocs'],
  component: SideItem,
  argTypes: {
    kind: { control: 'inline-radio', options: ['view', 'pigeonhole'] },
    current: { control: 'boolean' },
  },
};

const sidebarBackground = {
  background: 'var(--ink)',
  width: '264px',
  padding: 'var(--space-2)',
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
};

export const Current = {
  name: 'Current view, with its open count',
  args: {
    kind: 'view',
    current: true,
    href: '/inbox/all',
    count: '61',
    label: 'Inbox, 61 open',
    children: 'Inbox',
  },
  render: (args) => (
    <div style={sidebarBackground}>
      <SideItem {...args} />
    </div>
  ),
};

export const Pigeonhole = {
  name: 'Pigeonhole, marker and count',
  args: {
    kind: 'pigeonhole',
    href: '/hole/bug',
    count: '12',
    label: 'Bug, 12 open',
    children: 'Bug',
    marker: <Marker kind="bug" />,
  },
  render: (args) => (
    <div style={sidebarBackground}>
      <SideItem {...args} />
    </div>
  ),
};
