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
  sendReplyAction: async () => ({ ok: true, data: 'ok' as const }),
  takeOverAction: async () => ({ ok: true, data: 'ok' as const }),
  undoDraftAction: async () => ({ ok: true, data: 'ok' as const }),
}));

// The countdown's post-dispatch refresh reads the app router (OD10-09);
// the test renders outside one, so it stubs the router.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

import { AnswerArea } from './AnswerArea';
import type { AnswerAreaProps } from './AnswerArea';
import { Composer } from '@design/patterns/inbox/composer/Composer';

const base: AnswerAreaProps = {
  conversationId: 'cnv-viktor-renewal-terms',
  evidence: null,
  card: null,
  lowConfidence: null,
  paused: true,
  handoff: true,
  moveTargets: [],
  customerFirstName: 'Viktor',
  personFirstName: 'Wren',
  holeName: 'Needs a human',
  humanReply: null,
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

describe('the draft card action row (dialog directive, Dec 10 2026, todo_B9zKPdtC)', () => {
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
