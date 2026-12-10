/**
 * W-37's regression test: the handoff screen opens with the prototype's
 * reply bar (Write the reply) and the composer closed, not the answer
 * screen's open composer. The composer's own states are drawn in
 * design/prototypes/handoff.html — the paused refusal, the note, the
 * disabled Ask Ami act, Send reply and Cancel.
 *
 * Rendered server-side (react-dom/server) so the test needs no DOM and
 * no browser: it pins structure and words, which is what drifted.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// The actions module pulls Next.js and the database in; the component
// only receives them as click handlers, so the test stubs every action.
vi.mock('./actions', () => ({
  approveDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  askAmiAction: async () => ({ ok: true, data: 'ok' as const }),
  editDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  loopInTeammateAction: async () => ({ ok: true, data: 'ok' as const }),
  moveConversationAction: async () => ({ ok: true, data: 'ok' as const }),
  retryDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  sendDraftAsPersonAction: async () => ({ ok: true, data: 'ok' as const }),
  sendReplyAction: async () => ({ ok: true, data: 'ok' as const }),
  takeOverAction: async () => ({ ok: true, data: 'ok' as const }),
  undoDraftAction: async () => ({ ok: true, data: 'ok' as const }),
}));

// The countdown's post-dispatch refresh reads the app router (OD10-09);
// the test renders outside one, so it stubs the router.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

import { AnswerArea, personCanReply } from './AnswerArea';
import type { AnswerAreaProps } from './AnswerArea';
import type { DraftCardView } from './view';
import { AMI_COPY } from '@/core/ami/copy';
import { Composer } from '@design/patterns/inbox/composer/Composer';

const base: AnswerAreaProps = {
  conversationId: 'cnv-viktor-renewal-terms',
  evidence: null,
  card: null,
  lowConfidence: null,
  paused: true,
  handoff: true,
  moveTargets: [],
  replyAddressee: 'Viktor',
  personFirstName: 'Wren',
  holeName: 'Needs a human',
  humanReply: null,
  customerSpokeLast: false,
  loopIn: { suggestedFirstName: 'Marisol', loopedFirstNames: [] },
};

describe('AnswerArea on the handoff screen (W-37)', () => {
  it('opens with the reply bar and the composer closed', () => {
    const html = renderToStaticMarkup(<AnswerArea {...base} />);
    expect(html).not.toContain('<textarea');
    expect(html).toContain('Write the reply');
    expect(html).toContain('Loop in Marisol');
  });

  it('keeps Ask Ami honestly disabled while the hole pauses Ami', () => {
    const html = renderToStaticMarkup(<AnswerArea {...base} />);
    expect(html).toMatch(/disabled[^>]*>Ask Ami for a starting point</);
  });

  it('renders the answer screen paused states on a paused non-handoff thread', () => {
    const html = renderToStaticMarkup(<AnswerArea {...base} handoff={false} loopIn={null} />);
    expect(html).toContain('<textarea');
    expect(html).not.toContain('Write the reply');
    expect(html).toContain('Ami is paused. Write this one yourself.');
  });
});

describe('the answer surface after a person has replied (defect 9)', () => {
  const personSentCard: DraftCardView = { kind: 'sent', sentBy: 'user', refundNotice: null };
  const amiSentCard: DraftCardView = { kind: 'sent', sentBy: 'ami', refundNotice: null };

  it('stays open to the person whose reply was the last word (W-39)', () => {
    expect(personCanReply(null)).toBe(true);
    expect(personCanReply(personSentCard)).toBe(true);
    // Ami's own sent card still owns the surface — nobody re-replies to Ami.
    expect(personCanReply(amiSentCard)).toBe(false);
  });

  it('keeps the reply bar — and with it the composer — reachable after a person reply', () => {
    // The W-39 defect: Write the reply was visible but the composer keyed
    // on `!card`, so the bar hid and no textarea ever rendered. Both
    // surfaces now derive from personCanReply; this pins the bar on a
    // person-replied thread, the state that must open the composer again.
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        card={personSentCard}
        paused={false}
        handoff={false}
        humanReply={{ who: 'Wren', time: '2:04 PM' }}
      />,
    );
    expect(html).toContain('Write the reply');
    expect(html).not.toContain('<textarea');
  });
});

describe('the answer surface when the customer speaks last (todo_bWWWRJr7)', () => {
  const personSentCard: DraftCardView = { kind: 'sent', sentBy: 'user', refundNotice: null };
  const amiSentCard: DraftCardView = { kind: 'sent', sentBy: 'ami', refundNotice: null };

  it('shows the reply bar again on a Needs-a-human thread after a person reply and a customer follow-up', () => {
    // The retest's exact shape: Imani replied, the visitor wrote again,
    // and the footer offered only Done. The bar must come back — the
    // handoff state's sent-by line and the reply bar draw together
    // (handoff.html, sent-by-wren).
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        card={personSentCard}
        paused
        handoff
        customerSpokeLast
        humanReply={{ who: 'Imani', time: '12:50 AM' }}
      />,
    );
    expect(html).toContain('Write the reply');
    expect(html).toContain('data-testid="sent-by-line"');
    expect(html).not.toContain('<textarea');
  });

  it('keeps Ask Ami honestly disabled while the reserved hole pauses Ami', () => {
    // The re-opened bar is the handoff bar: Ask Ami works unless the hole
    // pauses Ami (the reserved Needs-a-human hole does — the disabled act
    // is the honest one there).
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        card={personSentCard}
        paused
        handoff
        customerSpokeLast
        humanReply={{ who: 'Imani', time: '12:50 AM' }}
      />,
    );
    expect(html).toMatch(/disabled[^>]*>Ask Ami for a starting point</);
  });

  it('shows the reply bar on a non-handoff thread after Ami sent last and the customer follows up', () => {
    // The sibling shape: Ami's approved send was the last word, the
    // customer wrote again — the person must be able to answer.
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        card={amiSentCard}
        paused={false}
        handoff={false}
        customerSpokeLast
        humanReply={null}
      />,
    );
    expect(html).toContain('Write the reply');
  });

  it('keeps the sent-by line up while the person reply is the last word (W-39, no regression)', () => {
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        card={personSentCard}
        paused
        handoff
        customerSpokeLast={false}
        humanReply={{ who: 'Imani', time: '12:50 AM' }}
      />,
    );
    expect(html).toContain('data-testid="sent-by-line"');
    expect(html).toContain('Write the reply');
    expect(html).not.toContain('<textarea');
  });
});

describe('the evidence card (W-22, the Dec 10 Notion facts)', () => {
  it('renders a fact with a source URL as a link and a fact without one as plain text', () => {
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        handoff={false}
        loopIn={null}
        evidence={{
          title: 'What Ami checked',
          rows: [
            {
              source: 'Notion',
              text: 'page "Help: refund policy"',
              sourceUrl: 'https://www.notion.so/birdseed/Help-refund-policy',
            },
            {
              source: 'Pigeon docs',
              text: 'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
              sourceUrl: 'https://github.com/obvious-labs/pigeon/tree/main/docs',
            },
            { source: 'Stripe', text: 'Two $29 charges.' },
          ],
        }}
      />,
    );
    expect(html).toContain('data-testid="evidence-card"');
    expect(html).toContain('What Ami checked');
    expect(html).toContain('href="https://www.notion.so/birdseed/Help-refund-policy"');
    expect(html).toContain('href="https://github.com/obvious-labs/pigeon/tree/main/docs"');
    expect(html).toContain('rel="noreferrer"');
    // The unlinked fact renders as plain text, not an anchor, and its source
    // sits in the card's bold fixed-width column.
    expect(html).toContain('<span>Two $29 charges.</span>');
    expect(html).toContain('<b>Stripe</b>');
  });
});

describe('the draft card action row (dialog directive, Dec 10 2026)', () => {
  const readyCard = {
    kind: 'ready',
    heading: 'Renewal terms',
    draftId: 'dft-viktor-1',
    setting: 'Ready for your review',
    body: 'Hi Viktor — the terms are attached.',
    refundOffer: null,
    approveChecked: false,
  } as const;

  it('keeps the primary Approve and send rightmost of the secondary actions', () => {
    const html = renderToStaticMarkup(
      <AnswerArea {...base} paused={false} handoff={false} card={readyCard} loopIn={null} />,
    );
    const edit = html.indexOf('>Edit draft<');
    const takeOver = html.indexOf('>Take it from here<');
    const approve = html.indexOf('>Approve and send<');
    expect(edit).toBeGreaterThan(-1);
    expect(takeOver).toBeGreaterThan(edit);
    expect(approve).toBeGreaterThan(takeOver);
  });
});

describe('the Draft only draft card (AL-1)', () => {
  const readyCard: AnswerAreaProps['card'] = {
    kind: 'ready',
    heading: 'Ami drafted a reply',
    draftId: 'drf-1',
    setting: 'Draft only · Pigeonhole',
    body: 'Ami’s words, never sent by Ami here.',
    refundOffer: null,
    approveChecked: false,
    draftOnly: true,
  };

  it('drops Approve and send and keeps Edit and Take over', () => {
    const html = renderToStaticMarkup(
      <AnswerArea {...base} handoff={false} loopIn={null} card={readyCard} paused={false} />,
    );
    expect(html).not.toContain('Approve and send');
    expect(html).toContain('Edit draft');
    expect(html).toContain('Take it from here');
  });

  it('keeps Approve and send on a card whose hole allows Ami to send', () => {
    const html = renderToStaticMarkup(
      <AnswerArea
        {...base}
        handoff={false}
        loopIn={null}
        card={{ ...readyCard, draftOnly: false }}
        paused={false}
      />,
    );
    expect(html).toContain('Approve and send');
  });

  it('says what the Draft only refusal means when the approve act is refused', () => {
    // The notice renders from the draftOnlySend state, which run() sets
    // from the approveDraftAction's 'draft_only' outcome — a static render
    // cannot click, so the words are pinned at the copy source.
    expect(AMI_COPY.draftOnlySendTitle).toBe('Draft only means you send it');
    expect(AMI_COPY.draftOnlySendWords).toContain('send it yourself');
    expect(AMI_COPY.draftOnlySendWords).toContain('take it from here');
  });

  it('offers a Send path on the Draft only card — never a stranded draft (Dec 10 live bug)', () => {
    // The live finding: PR #252's AL-1 change dropped Approve and send and
    // left nothing — personCanReply is false while a ready card shows, so
    // no composer rendered either. W-28 promises the person sends it AS
    // THEMSELVES; the card carries that send as the row's primary action.
    const html = renderToStaticMarkup(
      <AnswerArea {...base} handoff={false} loopIn={null} card={readyCard} paused={false} />,
    );
    expect(html).toContain('>Send<');
    expect(html).toContain('Edit draft');
    expect(html).toContain('Take it from here');
    expect(html).not.toContain('Approve and send');
  });

  it('keeps the Send path on a failed Draft only card in place of Try again', () => {
    // Try again would send as Ami, which Draft only refuses at the server;
    // the person's Send stays the way out (the same AL-1 shape).
    const failedCard: AnswerAreaProps['card'] = {
      kind: 'failed',
      heading: 'Ami drafted a reply',
      draftId: 'drf-1',
      setting: 'Draft only · Pigeonhole',
      body: 'Ami’s words, never sent by Ami here.',
      refundOffer: null,
      approveChecked: false,
      notSentWords: 'Gmail did not accept it.',
      draftOnly: true,
    };
    const html = renderToStaticMarkup(
      <AnswerArea {...base} handoff={false} loopIn={null} card={failedCard} paused={false} />,
    );
    expect(html).toContain('>Send<');
    expect(html).not.toContain('Try again');
    expect(html).not.toContain('Approve and send');
  });

  it('opens the taken-over composer EMPTY — the take-over never writes Ami’s words under Wren’s name (W-27, the Dec 10 dogfood walk, defect 2)', () => {
    // The Dec 10 dogfood walk (defect 2) found the composer prefilled with the draft text; the
    // criterion (W-27) and the answer prototype (inbox-take-over) draw an
    // empty composer: "Your reply to Nell", "Sends from Wren, not from
    // Ami.", with nothing in it.
    const takenCard: AnswerAreaProps['card'] = {
      kind: 'taken',
      line: 'You took this one. Ami’s draft is set aside.',
      composer: {
        label: 'Your reply to Nell',
        note: 'Sends from Wren, not from Ami.',
        body: '',
      },
    };
    const html = renderToStaticMarkup(
      <AnswerArea {...base} handoff={false} loopIn={null} card={takenCard} paused={false} />,
    );
    expect(html).toContain('<textarea');
    expect(html).not.toContain('Hi there! The difference is in how much Ami does on its own.');
  });
});

describe('the handoff composer (handoff.html states)', () => {
  it('carries the paused refusal, the note and the three buttons', () => {
    const html = renderToStaticMarkup(
      <Composer
        kind="reply"
        label="Your reply to Viktor"
        id="pg-composer-cnv"
        notice="Ami is paused. Write this one yourself."
        note="Sends from Wren, not from Ami."
        sendLabel="Send reply"
        ask={{ label: 'Ask Ami for a starting point', disabled: true }}
        cancelLabel="Cancel"
      />,
    );
    expect(html).toContain('Your reply to Viktor');
    expect(html).toContain('Ami is paused. Write this one yourself.');
    expect(html).toMatch(/role="status"[^>]*>Ami is paused/);
    expect(html).toContain('<textarea');
    expect(html).toContain('Sends from Wren, not from Ami.');
    expect(html).toContain('Send reply');
    expect(html).toMatch(/disabled[^>]*>Ask Ami for a starting point</);
    expect(html).toContain('Cancel');
  });

  it('offers Ask Ami enabled and hides the refusal where Ami may act', () => {
    const html = renderToStaticMarkup(
      <Composer
        kind="reply"
        label="Your reply to Viktor"
        id="pg-composer-cnv"
        note="Sends from Wren, not from Ami."
        sendLabel="Send reply"
        ask={{ label: 'Ask Ami for a starting point' }}
      />,
    );
    expect(html).not.toContain('Ami is paused');
    expect(html).not.toMatch(/disabled[^>]*>Ask Ami/);
  });
});
