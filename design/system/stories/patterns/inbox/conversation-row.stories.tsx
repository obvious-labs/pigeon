import { ConversationRow } from '../../../patterns/inbox/conversation-row/ConversationRow';
import { Marker } from '../../../components/Marker';
import { Chip } from '../../../components/Chip';
import '../../../tokens.css';
import '../../../fonts.css';

const meta = {
  title: 'Patterns/Inbox/Conversation row',
  component: ConversationRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'One conversation in the queue.',
          '',
          '**Rules.** Time in mono, subject bold, one-line snippet that truncates; the open row carries aria-current.',
          '',
          '**Accessibility.** The accessible name is the row\'s own words (name, time, subject, snippet, chip) — no aria-label override, so the name can never drift from the visible text (WCAG 2.5.3); aria-current on the open row.',
        ].join('\n'),
      },
    },
  },
} satisfies Record<string, unknown>;

export default meta;

const open = {
  href: '/inbox/how-to/cnv_1g7ll4cbk01ecgdl048z',
  name: 'Oskar Oyelowo',
  marker: <Marker kind="how-to" />,
  time: '10:36 AM',
  subject: 'How do I invite a teammate?',
  snippet: 'Hi, how do I invite a teammate to our workspace?',
  chip: <Chip tone="green">Sent by Ami</Chip>,
};

export const Open = {
  name: 'The open row',
  render: () => (
    <div style={{ width: 320 }}>
      <ConversationRow {...open} current />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '320x123', viewport: 1440 },
  },
};

export const Waiting = {
  name: 'A waiting row',
  render: () => (
    <div style={{ width: 320 }}>
      <ConversationRow
        href="/inbox/feature-request/cnv_6aspgz7mr2pfz59cfqsi"
        name="Cedric Quennell"
        marker={<Marker kind="feature-request" />}
        time="10:20 AM"
        subject="Different rates for weekends"
        snippet="We bill weekend work at a higher rate. Could the rate depend on the day?"
        chip={<Chip tone="solid">Needs you</Chip>}
      />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox', size: '320x124', viewport: 1440 },
  },
};

export const Phone = {
  name: 'Phone row',
  render: () => (
    <div style={{ width: 320 }}>
      <ConversationRow {...open} current />
    </div>
  ),
  parameters: {
    design: { prototype: 'answer.html#inbox-phone', size: '389x123', viewport: 390 },
    viewport: { defaultViewport: 'ds390' },
  },
};
