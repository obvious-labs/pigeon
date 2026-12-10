import { Menu, MenuItem, MenuLabel, MenuSublabel } from '../../components/Menu';

export default {
  title: 'Components/Menu',
  tags: ['autodocs'],
  component: Menu,
  argTypes: {
    title: { control: 'text' },
    label: { control: 'text' },
  },
};

export const Account = {
  name: 'Account, from the account trigger',
  render: () => (
    <Menu label="Wren Castellanos, account menu">
      <MenuLabel>
        Wren Castellanos
        <MenuSublabel>Bird Seed</MenuSublabel>
      </MenuLabel>
      <MenuItem href="/feedback">Feedback</MenuItem>
      <MenuItem href="/team" current>
        Team
      </MenuItem>
      <MenuItem href="/billing">Billing</MenuItem>
      <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
      <MenuItem>Rename workspace</MenuItem>
      <MenuItem>Sign out</MenuItem>
    </Menu>
  ),
};

export const Snooze = {
  name: 'Snooze until, with a mono title',
  render: () => (
    <Menu title="Snooze until" label="Snooze until">
      <MenuItem>Later today</MenuItem>
      <MenuItem>Tomorrow morning</MenuItem>
      <MenuItem>Next Monday</MenuItem>
    </Menu>
  ),
};
