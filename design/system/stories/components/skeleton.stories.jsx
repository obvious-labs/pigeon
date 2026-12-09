import { Skeleton } from '../../components/Skeleton';

export default {
  title: 'Components/Skeleton',
  tags: ['autodocs'],
  component: Skeleton,
  parameters: {
    docs: {
      description: {
        component: [
          'One pulsed placeholder block for content still on its way.',
          '',
          '**Rules.** Wrap a group of skeletons in a labelled status region — the AmiWaiting pattern composes them that way. No shimmer gradients; the pulse is the whole effect.',
          '',
          '**Accessibility.** Decorative (aria-hidden); the wrapping region does the announcing.',
        ].join('\n'),
      },
    },
  },
};

const column = { display: 'grid', gap: '8px', width: '280px', padding: '16px' };

export const Single = {
  name: 'One block',
  render: () => (
    <div style={{ ...column, background: 'var(--surface)' }}>
      <Skeleton width="40%" height={12} />
    </div>
  ),
};

export const Lines = {
  name: 'A stack of lines, as AmiWaiting draws them',
  render: () => (
    <div style={{ ...column, background: 'var(--surface)' }}>
      <Skeleton width="40%" height={12} />
      <Skeleton height={12} />
      <Skeleton width="85%" height={12} />
    </div>
  ),
};
