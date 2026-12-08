import { ThreadMessage } from '../../../patterns/inbox/thread-message/ThreadMessage';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Thread message',
  component: ThreadMessage,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'One message inside the conversation thread.',
          '',
          "**Rules.** Who wrote it and when sit above the words; Ami's messages carry the violet treatment.",
          '',
          '**Accessibility.** Author and time are read before the body.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Ami = {
  name: "Ami's reply in the thread",
  render: () => (
    <div style={{ width: 520 }}>
      <ThreadMessage
        from="ami"
        who="Ami"
        time="10:38 AM"
        body="Hi Oskar, in Bird Seed open Settings, then People, and choose Add a person. They get an email and join with one click."
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '520x111', viewport: 1440 },
  },
};
