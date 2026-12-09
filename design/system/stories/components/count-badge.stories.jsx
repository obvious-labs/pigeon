import { CountBadge } from '../../components/CountBadge';
import { SideItem } from '../../components/SideItem';

export default {
  title: 'Components/Count badge',
  tags: ['autodocs'],
  component: CountBadge,
  argTypes: {
    variant: { control: 'inline-radio', options: ['default', 'hole'] },
  },
  parameters: {
    docs: {
      description: {
        component: [
          'The little mono count at the end of a sidebar row: "61", "6 of 6", "6 drafts".',
          '',
          '**Rules.** The current row turns its badge white — that rule lives in side-item.css, not here. A pigeonhole\'s own count keeps its color even when the row is current (variant="hole").',
          '',
          '**Accessibility.** The number reads as part of the row\'s link text.',
        ].join('\n'),
      },
    },
  },
};

const onInk = { display: 'grid', gap: '4px', width: '280px', padding: '16px', background: 'var(--ink)', borderRadius: '8px' };

export const OnRows = {
  name: 'On sidebar rows',
  render: () => (
    <div style={onInk}>
      <SideItem href="#" count="61">
        All conversations
      </SideItem>
      <SideItem href="#" count="6 of 6" current>
        Needs a human
      </SideItem>
      <SideItem href="#" kind="pigeonhole" count="6 drafts" marker="billing">
        Billing
      </SideItem>
    </div>
  ),
};

export const Alone = {
  name: 'On its own',
  render: () => (
    <div style={{ padding: '16px', background: 'var(--ink)' }}>
      <CountBadge>61</CountBadge>
    </div>
  ),
};
