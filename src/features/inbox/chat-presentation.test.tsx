/**
 * The chat presentation render contracts (the Dec 9 sweep, D-11, D-12,
 * D-16, D-17, D-18, D-20), rendered server-side like AnswerArea.test.tsx:
 * structure and words are what drifted, and the test needs no DOM.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The screen's client leaves pull the actions module (the database lives
// behind each action); the screen only wires them to buttons, so the test
// stubs them.
vi.mock('./actions', () => ({
  snoozeConversationAction: async () => undefined,
  markDoneAction: async () => undefined,
  reopenConversationAction: async () => undefined,
  assignConversationAction: async () => undefined,
  moveConversationAction: async () => undefined,
  approveDraftAction: async () => undefined,
  undoDraftAction: async () => undefined,
  editDraftAction: async () => undefined,
  takeOverAction: async () => undefined,
  retryDraftAction: async () => undefined,
  sendReplyAction: async () => undefined,
  askAmiAction: async () => undefined,
  loopInTeammateAction: async () => undefined,
}));

// An open thread mounts AnswerArea, whose undo countdown reads the app
// router (OD10-09); the test renders outside one, so it stubs the router.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

import { ConversationRow } from '@design/patterns/inbox/conversation-row/ConversationRow';
import { ThreadMessage } from '@design/patterns/inbox/thread-message/ThreadMessage';
import { ConversationScreen } from './ConversationScreen';
import { linkMessageBody } from './message-links';
import type { ConversationScreenProps } from './ConversationScreen';

// A minimal screen: one message in the thread, no answer work (done), and
// a customer panel with nothing known — the D-16/D-17 empty state.
const screenProps: ConversationScreenProps = {
  backHref: '/inbox/all',
  queue: {
    title: 'All conversations',
    count: '5 open',
    filters: [],
    rows: [],
  },
  conversation: {
    subject: 'How do I pause Ami for a day? [Pigeon test, Draft only lets Ami draft]',
    holeName: 'Chats',
    sortNote: null,
    assigneeName: null,
    promisedChip: null,
    sentByChip: null,
    snoozedChip: null,
    messages: [
      { who: 'Imani Brooks', time: '10:29 AM', from: 'person', body: 'Plain words, no links.' },
    ],
    logLines: [],
    handoffNote: null,
    isDone: true,
    answer: {
      conversationId: 'cnv-1',
      evidence: null,
      card: null,
      lowConfidence: null,
      paused: false,
      handoff: false,
      moveTargets: [],
      replyAddressee: 'Imani',
      personFirstName: 'Wren',
      holeName: 'Chats',
      humanReply: null,
      customerSpokeLast: false,
      loopIn: null,
    },
    snoozedNotice: null,
    doneNotice: null,
  },
  tools: {
    conversationId: 'cnv-1',
    isSnoozed: false,
    isAssigned: false,
    snoozeChoices: [],
    moveTargets: [],
    assignTargets: [],
  },
  details: {
    name: 'Imani Brooks',
    email: null,
    company: null,
    facts: [],
    connected: null,
    earlier: [],
    whosOnIt: { label: 'Who\u2019s on it', rows: [] },
  },
};

const chatRowProps = {
  href: '/inbox/all/cnv-chat-1',
  name: 'Imani Brooks',
  time: '10:29 AM',
  subject: 'How do I pause Ami for a day? [Pigeon test, Draft only lets Ami draft]',
  snippet: '',
  chip: (
    <>
      <span className="pg-chip">Sent by Ami</span>
      <span className="pg-chip pg-chip--solid">Ami stepped back</span>
    </>
  ),
};

const mailRowProps = {
  ...chatRowProps,
  href: '/inbox/all/cnv-mail-1',
  subject: 'Pausing our plan for the summer',
  snippet: 'We close the studio in July. Can we pause our plan for the month?',
  chip: <span className="pg-chip">Needs you</span>,
};

describe('ConversationRow on a chat row (D-11, D-12)', () => {
  it('renders the first message once, as the subject, with no snippet span', () => {
    const html = renderToStaticMarkup(<ConversationRow {...chatRowProps} />);
    // The words appear exactly once (the subject), never as a second snippet.
    expect(html.match(/How do I pause Ami for a day/g) ?? []).toHaveLength(1);
    expect(html).toContain('pg-row-subject--solo');
    expect(html).not.toContain('pg-row-snip');
  });

  it('wraps the status chips in one .pg-row-chips row (D-12)', () => {
    const html = renderToStaticMarkup(<ConversationRow {...chatRowProps} />);
    expect(html).toContain('pg-row-chips');
    expect(html).toContain('Sent by Ami');
    expect(html).toContain('Ami stepped back');
  });

  it('keeps the subject-over-snippet shape on rows with a snippet', () => {
    const html = renderToStaticMarkup(<ConversationRow {...mailRowProps} />);
    expect(html).not.toContain('pg-row-subject--solo');
    expect(html).toContain('pg-row-snip');
    expect(html).toContain('We close the studio in July.');
  });
});

describe('ThreadMessage link rendering (D-18)', () => {
  it('renders a URL as an anchor that opens in a new tab, with rel=noopener nofollow, and plain text around it', () => {
    const html = renderToStaticMarkup(
      <ThreadMessage
        who="Imani Brooks"
        time="10:29 AM"
        body="See https://trypigeon.app/docs."
        segments={linkMessageBody('See https://trypigeon.app/docs.')}
      />,
    );
    // A URL leaves the app (the Dec 10 drift walk): the anchor carries
    // target=_blank and, with it, the noopener/noreferrer posture.
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener nofollow"');
    expect(html).toContain('href="https://trypigeon.app/docs"');
    // The sentence period stays outside the anchor's words and href.
    expect(html).toContain('</a>.');
  });

  it('leaves a plain body with no anchor', () => {
    const html = renderToStaticMarkup(<ThreadMessage who="Ami" time="10:30 AM" body="No links." />);
    expect(html).not.toContain('<a ');
  });
});

describe('the customer panel words (D-16, D-17)', () => {
  it('hides a placeholder visitor address and says No email yet (D-16)', () => {
    const html = renderToStaticMarkup(<ConversationScreen {...screenProps} />);
    expect(html).not.toContain('chat.pigeon.invalid');
    expect(html).toContain('No email yet');
  });

  it('never renders the unknown-fact placeholders (D-17)', () => {
    const html = renderToStaticMarkup(<ConversationScreen {...screenProps} />);
    expect(html).not.toContain('Not checked yet');
    expect(html).not.toContain('None yet');
  });

  it('renders no answer surface on a done thread even when the customer spoke last (todo_bWWWRJr7 iv)', () => {
    // The retest bug must not reappear in reverse: Done closes the thread,
    // and a closed thread draws no reply bar, no composer — the answer
    // area is not rendered at all (ConversationScreen gates on isDone).
    const html = renderToStaticMarkup(
      <ConversationScreen
        {...screenProps}
        conversation={{
          ...screenProps.conversation,
          isDone: false,
          answer: { ...screenProps.conversation.answer, customerSpokeLast: true },
        }}
      />,
    );
    expect(html).toContain('Write the reply');
    // The done screen: the same props with isDone true draw none of it.
    const doneHtml = renderToStaticMarkup(
      <ConversationScreen
        {...screenProps}
        conversation={{
          ...screenProps.conversation,
          isDone: true,
          answer: { ...screenProps.conversation.answer, customerSpokeLast: true },
        }}
      />,
    );
    expect(doneHtml).not.toContain('Write the reply');
    expect(doneHtml).not.toContain('<textarea');
  });

  it('puts words under the Who\u2019s-on-it heading when nobody is assigned (D-17)', () => {
    const html = renderToStaticMarkup(<ConversationScreen {...screenProps} />);
    // The label text renders apostrophe-escaped in static markup; the
    // testid pins the section and the words pin the empty state.
    expect(html).toContain('data-testid="whos-on-it"');
    expect(html).toContain('No one yet. Assign someone from the header.');
  });

  it('backs the thread with an arrowed link that names the list (D-20)', () => {
    const html = renderToStaticMarkup(<ConversationScreen {...screenProps} />);
    expect(html).toContain('Back to All conversations');
    expect(html).toContain('M10 3 L5 8 L10 13');
  });
});
