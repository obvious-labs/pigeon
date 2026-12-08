import { SideItem } from '../../../patterns/app-shell/side-item/SideItem';
import { Marker } from '../../../components/Marker';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/App shell/Sidebar item',
  component: SideItem,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'One view or pigeonhole in the sidebar.',
          '',
          '**Rules.** Counts in mono; the current view carries aria-current; pigeonhole items carry their marker.',
          '',
          '**Accessibility.** aria-label "name, count open"; aria-current="page" on the open view.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Current = {
  name: 'The current view',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <SideItem href="/inbox/all" current label="Inbox, 61 open" count="61">
        Inbox
      </SideItem>
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '208x44', viewport: 1440 },
  },
};

export const Pigeonhole = {
  name: 'A pigeonhole with its marker',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <SideItem kind="pigeonhole" href="/inbox/bug" label="Bug, 12 open" marker={<Marker kind="bug" />} count="12">
        Bug
      </SideItem>
    </div>
  ),
  parameters: {
    design: { prototype: 'tune.html#ami', size: '208x40', viewport: 1440 },
  },
};
