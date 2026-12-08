import { Composer } from '../../../patterns/inbox/composer/Composer';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Composer',
  component: Composer,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'Writing a reply or a flock update.',
          '',
          '**Rules.** Says who it sends as; one filled button to send.',
          '',
          '**Accessibility.** A labelled textarea; the send button states its action.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

export const Reply = {
  name: 'Reply as Wren',
  render: () => (
    <div style={{ width: 580 }}>
      <Composer
        kind="reply"
        label="Your reply to Nell"
        id="pg-reply-nell"
        note="Sends from Wren, not from Ami."
        sendLabel="Send"
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-take-over', size: '580x297', viewport: 1440 },
  },
};

export const Update = {
  name: 'Writing a flock update',
  render: () => (
    <div style={{ width: 299 }}>
      <Composer
        kind="update"
        title="Write an update to all 41"
        id="fl-update-text"
        defaultValue="The fix for Safari exports is in review now. We expect it live by Friday, and you'll hear from us the moment it is."
        preview={{
          label: 'What each person gets',
          subject: 'From Wren Castellanos, in their own thread',
          body: "Hi Nell, the fix for Safari exports is in review now. We expect it live by Friday, and you'll hear from us the moment it is.",
          meta: 'Each of the 41 gets it once, on the channel they wrote on.',
        }}
        sendLabel="Send to 41 people"
        cancelLabel="Cancel"
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'flock.html#flock-write-update', size: '299x552', viewport: 1440 },
  },
};
