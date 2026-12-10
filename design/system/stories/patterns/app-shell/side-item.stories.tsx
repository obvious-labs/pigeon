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
          'A long name truncates on one line with an ellipsis at the row width; the count (or "No mail yet") never wraps — one right-aligned line — and the row height is fixed across all rows. The truncation is visual only: the full name stays in the link\'s own words (WCAG 2.5.3: no aria-label override) and `title` surfaces it on hover.',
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

export const LongName = {
  name: 'A long name truncates, the count never wraps',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <SideItem
        kind="pigeonhole"
        href="/inbox/feature-request"
        marker={<Marker kind="feature-request" />}
        count="No mail yet"
      >
        Feature request
      </SideItem>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The seed\'s widest hole at the sidebar\'s 208px: the name truncates on one line with an ellipsis, "No mail yet" stays one right-aligned line, and the row keeps the pigeonhole\'s fixed height. The truncation is visual only — the accessible name still reads "Feature request No mail yet" (WCAG 2.5.3: no aria-label override), and `title` surfaces the full name on hover.',
      },
    },
  },
};

export const LongCount = {
  name: 'A long count beside a short name',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <SideItem href="/connectors" count="1 of 6">
        Connectors
      </SideItem>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The long-count case: "1 of 6" is one right-aligned line that never wraps or shrinks, on the same axis as "No mail yet" — same width, same alignment, same truncation behavior. No special casing per row.',
      },
    },
  },
};
