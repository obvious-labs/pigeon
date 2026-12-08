import type { Meta, StoryObj } from '@storybook/react';
import { SideFind } from '../../../patterns/app-shell/side-find/SideFind';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/App shell/Sidebar find',
  component: SideFind,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'Find at the top of the sidebar.',
          '',
          '**Rules.** A search field, never a button that opens a page.',
          '',
          '**Accessibility.** input type="search" with aria-label="Find". Enter runs it; Escape clears it.',
        ].join('\n'),
      },
    },
  },
} satisfies Meta<typeof SideFind>;

export default meta;

export const Default: StoryObj = {
  name: 'Empty find field',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <SideFind />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '208x40', viewport: 1440 },
  },
};
