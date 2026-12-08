import { ChatWidgetFrame } from '../../../patterns/chat-widget/ChatWidgetFrame';
import { Button } from '../../../components/Button';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Chat widget/Chat widget',
  component: ChatWidgetFrame,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    controls: { disable: true },
    docs: {
      description: {
        component: [
          'The customer-facing chat window on Bird Seed.',
          '',
          '**Rules.** Says "A person is on the way" when a human takes over; starters are real questions.',
          '',
          '**Accessibility.** A labelled log with a close button; messages read oldest first.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

function stop(event: { preventDefault: () => void }) {
  event.preventDefault();
}

export const Default = {
  name: 'Offering help',
  render: () => (
    <div style={{ width: 400, height: 640 }}>
      <ChatWidgetFrame
        title="Ami"
        tagline="Bird Seed's AI agent. A person is one tap away."
        onSubmit={stop}
        onClose={() => {}}
      >
        <div style={{ margin: 'auto 0', alignSelf: 'center', textAlign: 'center' }}>
          <b style={{ display: 'block', fontSize: 16 }}>Ask a question</b>
          <span style={{ color: 'var(--text-secondary)' }}>
            Ami answers first. Choose Talk to a person at any time.
          </span>
          <div className="pg-widget-starters">
            <Button tone="secondary" size="sm">
              I have a question about billing
            </Button>
            <Button tone="secondary" size="sm">
              Something isn't working
            </Button>
            <Button tone="secondary" size="sm">
              How do I get started?
            </Button>
          </div>
        </div>
      </ChatWidgetFrame>
    </div>
  ),
  parameters: {
    design: { prototype: 'customer.html#chat-widget', size: '400x640', viewport: 1440 },
  },
};

export const Conversation = {
  name: 'In conversation',
  render: () => (
    <div style={{ width: 400, height: 640 }}>
      <ChatWidgetFrame
        title="Ami"
        tagline="Bird Seed's AI agent. A person is one tap away."
        onSubmit={stop}
        onClose={() => {}}
        actions={
          <Button tone="secondary" size="sm">
            Talk to a person
          </Button>
        }
      >
        <p className="pg-widget-me" style={{ margin: 0, overflowWrap: 'anywhere' }}>
          How do I get started?
        </p>
        <p className="pg-widget-ami" style={{ alignSelf: 'flex-start', margin: 0 }}>
          Ami is writing
        </p>
      </ChatWidgetFrame>
    </div>
  ),
  parameters: {
    design: {
      prototype: 'customer.html#chat-widget-conversation',
      size: '400x640',
      viewport: 1440,
    },
  },
};
