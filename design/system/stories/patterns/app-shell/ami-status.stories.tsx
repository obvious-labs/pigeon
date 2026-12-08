import { AmiStatus } from '../../../patterns/app-shell/ami-status/AmiStatus';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/App shell/Ami status',
  component: AmiStatus,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'The live Ami line at the foot of the sidebar.',
          '',
          '**Rules.** One bold status line and one line of what it did today.',
          '',
          '**Accessibility.** A status that updates politely.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Working = {
  name: 'Working',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <AmiStatus state="working" title="Ami is working" detail="38 answered alone today. 6 drafts wait for you." />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '208x85', viewport: 1440 },
  },
};

export const Paused = {
  name: 'Paused',
  render: () => (
    <div style={{ width: 208, background: 'var(--ink)' }}>
      <AmiStatus
        state="paused"
        title="Ami is paused"
        detail="Messages are still sorted, and nothing is drafted or sent."
        resumeLabel="Resume Ami"
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-ami-paused', size: '208x156', viewport: 1440 },
  },
};
