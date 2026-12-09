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
          '**Accessibility.** The accessible name is the link\'s own words (name and count) — no aria-label override, so the name can never drift from the visible text (WCAG 2.5.3); aria-current="page" on the open view.',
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
      <SideItem href="/inbox/all" current count="61">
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
      <SideItem kind="pigeonhole" href="/inbox/bug" marker={<Marker kind="bug" />} count="12">
        Bug
      </SideItem>
    </div>
  ),
  parameters: {
    design: { prototype: 'tune.html#ami', size: '208x40', viewport: 1440 },
  },
};
