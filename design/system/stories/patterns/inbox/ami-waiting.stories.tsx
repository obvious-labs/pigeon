import { AmiWaiting } from '../../../patterns/inbox/ami-waiting/AmiWaiting';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Ami waiting',
  component: AmiWaiting,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'What shows while Ami is on a long errand: the turning ring, the status words, placeholder blocks shaped like the answer that will arrive.',
          '',
          '**Rules.** Shows only when nothing of the answer has arrived yet — the first evidence or draft block replaces it. Ask Ami is the one act this covers; quick acts keep the disabled-button signal.',
          '',
          '**Accessibility.** The spinner announces "Ami is working" through role="status"; the skeleton blocks are decorative.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const WhileAsking = {
  name: 'While Ami works on the ask',
  args: {},
};
