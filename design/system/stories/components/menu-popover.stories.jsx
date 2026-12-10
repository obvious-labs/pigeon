import { MenuPopover, MenuItem, MenuLabel, MenuSublabel } from '../../components/Menu';
import { Button } from '../../components/Button';
import { Avatar } from '../../components/Avatar';

export default {
  title: 'Components/MenuPopover',
  tags: ['autodocs'],
  component: MenuPopover,
  argTypes: {
    contentRole: { control: 'inline-radio', options: ['menu', 'region', 'none'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'A trigger plus its menu, owning open and close, Escape, outside-click close, arrow-key navigation, focus return to the trigger on every close path, and edge flipping. Call sites pass the trigger and the items and wire none of the behavior themselves. On the phone (under 800px) a `sheet` menu opens as a titled bottom sheet instead.',
      },
    },
  },
};

export const Closed = {
  name: 'Closed, the trigger',
  render: () => (
    <MenuPopover
      label="Snooze until"
      trigger={(props) => (
        <Button tone="secondary" {...props}>
          Snooze
        </Button>
      )}
    >
      <MenuItem>Later today</MenuItem>
      <MenuItem>Tomorrow morning</MenuItem>
      <MenuItem>Next Monday</MenuItem>
    </MenuPopover>
  ),
};

export const Open = {
  name: 'Open under its trigger',
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ minHeight: 260 }}>
      <MenuPopover
        defaultOpen
        title="Snooze until"
        label="Snooze until"
        trigger={(props) => (
          <Button tone="secondary" {...props}>
            Snooze
          </Button>
        )}
      >
        <MenuItem>Later today</MenuItem>
        <MenuItem>Tomorrow morning</MenuItem>
        <MenuItem>Next Monday</MenuItem>
      </MenuPopover>
    </div>
  ),
};

export const FlippedAbove = {
  name: 'Flipped above when the room below is short',
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ display: 'flex', alignItems: 'flex-end', minHeight: 300 }}>
      <MenuPopover
        defaultOpen
        label="Wren Castellanos, account menu"
        trigger={(props) => (
          <Button tone="secondary" {...props}>
            Account
          </Button>
        )}
      >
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
      </MenuPopover>
    </div>
  ),
};

export const ClampedToViewport = {
  name: 'Clamped to the viewport when neither side fits (MV-1)',
  parameters: { layout: 'fullscreen' },
  render: () => (
    // A short viewport with the trigger near the top: the list fits on
    // neither side, so the popover opens downward and clamps its bottom
    // edge to the viewport's lower edge instead of running off-screen.
    <div style={{ height: '100vh' }}>
      <div style={{ paddingTop: 24 }}>
        <MenuPopover
          defaultOpen
          title="Move to"
          label="Move to"
          trigger={(props) => (
            <Button tone="secondary" {...props}>
              Move
            </Button>
          )}
        >
          <MenuItem current>Billing</MenuItem>
          <MenuItem>Bug</MenuItem>
          <MenuItem>How-to</MenuItem>
          <MenuItem>Feature request</MenuItem>
          <MenuItem>Urgent</MenuItem>
          <MenuItem>Needs a human</MenuItem>
          <MenuItem>Kind words</MenuItem>
          <MenuItem>Shooed</MenuItem>
        </MenuPopover>
      </div>
    </div>
  ),
};

export const Region = {
  name: 'Region of links, Find’s matches',
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ minHeight: 220 }}>
      <MenuPopover
        defaultOpen
        contentRole="region"
        label="Matches"
        anchored={false}
        contentClassName="pg-side-find-panel"
        trigger={() => (
          <input type="search" className="pg-side-find-field" aria-label="Find" placeholder="Find" defaultValue="charged" readOnly />
        )}
      >
        <a className="pg-menu-item pg-find-result" href="/inbox/billing">
          <span>I was charged twice this month</span>
          <span className="pg-find-detail">Nell Abara</span>
        </a>
        <a className="pg-menu-item pg-find-result" href="/inbox/billing">
          <span>Receipt went to the wrong email</span>
          <span className="pg-find-detail">Yusuf Rahal</span>
        </a>
      </MenuPopover>
    </div>
  ),
};

export const SheetPhone = {
  name: 'Phone sheet, Snooze until',
  parameters: { viewport: { defaultViewport: 'ds390' } },
  render: () => (
    <MenuPopover
      defaultOpen
      sheet
      sheetTitle="Snooze until"
      label="Snooze until"
      trigger={(props) => (
        <Button tone="secondary" {...props}>
          Snooze
        </Button>
      )}
    >
      <MenuItem>Later today</MenuItem>
      <MenuItem>Tomorrow morning</MenuItem>
      <MenuItem>Next Monday</MenuItem>
    </MenuPopover>
  ),
};

export const SheetGrabPhone = {
  name: 'Phone sheet with the grab handle, the Menu sheet',
  parameters: { viewport: { defaultViewport: 'ds390' } },
  render: () => (
    <MenuPopover
      defaultOpen
      sheet
      sheetTitle="Menu"
      sheetGrab
      contentRole="none"
      label="Menu"
      trigger={(props) => (
        <Button tone="secondary" {...props}>
          Menu
        </Button>
      )}
    >
      <h3 className="pg-sheet-label">Workspace</h3>
      <div role="menu">
        <MenuItem href="/feedback">
          <span>Feedback</span>
          <span className="pg-phone-menu-count">0</span>
        </MenuItem>
        <MenuItem href="/team">Team</MenuItem>
        <MenuItem href="/billing">Billing</MenuItem>
        <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
      </div>
      <h3 className="pg-sheet-label">Account</h3>
      <div className="pg-me">
        <Avatar fill="#C9CFD9" ink="#15171C">WC</Avatar>
        <span className="pg-me-words">
          <b>Wren Castellanos</b>
          <small>Head of customers</small>
          <small className="pg-menu-sublabel">Bird Seed</small>
        </span>
      </div>
      <div role="menu">
        <MenuItem>Rename workspace</MenuItem>
        <MenuItem>Sign out</MenuItem>
      </div>
    </MenuPopover>
  ),
};
