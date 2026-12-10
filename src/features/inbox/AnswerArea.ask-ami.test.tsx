// woc_er4 + woc_er5 behavior tests: the Ask Ami act shows the library
// Button's busy spinner while the model round trip runs, a model outage
// draws its own notice (never the conflict copy) with the composer still
// usable, and an unexpected throw draws the one beside-the-control
// sentence instead of reaching the page boundary. These run in happy-dom
// (per-file environment) because the states are click-driven; the rest of
// the suite stays server-rendered.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// The actions module pulls Next.js and the database in; the component only
// receives them as click handlers, so the test stubs every action and
// rewrites askAmiAction per test. The ask mock's data is the outcome
// union's widest member set the tests drive.
type AskResult = { ok: true; data: 'ok' | 'model_down' | 'cant_be_done' | 'not_found' };
const askAmi = vi.fn((): Promise<AskResult> => Promise.resolve({ ok: true, data: 'ok' }));
vi.mock('./actions', () => ({
  approveDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  askAmiAction: () => askAmi(),
  editDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  loopInTeammateAction: async () => ({ ok: true, data: 'ok' as const }),
  moveConversationAction: async () => ({ ok: true, data: 'ok' as const }),
  retryDraftAction: async () => ({ ok: true, data: 'ok' as const }),
  sendReplyAction: async () => ({ ok: true, data: 'ok' as const }),
  takeOverAction: async () => ({ ok: true, data: 'ok' as const }),
  undoDraftAction: async () => ({ ok: true, data: 'ok' as const }),
}));

// The countdown's post-dispatch refresh reads the app router; the test
// renders outside one, so it stubs the router.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
}));

import { AnswerArea } from './AnswerArea';
import type { AnswerAreaProps } from './AnswerArea';
import { AMI_COPY } from '@/core/ami/copy';
import { ACTION_FAILED, MODEL_DOWN } from '@/core/shared/error-words';

const base: AnswerAreaProps = {
  conversationId: 'cnv-viktor-renewal-terms',
  evidence: null,
  card: null,
  lowConfidence: null,
  paused: false,
  handoff: false,
  moveTargets: [],
  replyAddressee: 'Viktor',
  personFirstName: 'Wren',
  holeName: 'How-to',
  humanReply: null,
  customerSpokeLast: false,
  loopIn: null,
};

let container: HTMLElement;
let root: Root;

function renderAnswerArea(props: Partial<AnswerAreaProps> = {}) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<AnswerArea {...base} {...props} />);
  });
}

function pressAskAmi() {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>('[data-testid="reply-bar"] button'),
  ].find((candidate) => candidate.textContent?.includes(AMI_COPY.askStartingPointAction));
  if (!button) throw new Error('the reply bar has no Ask Ami button');
  act(() => {
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    button.click();
  });
}

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

describe('the Ask Ami act (woc_er4)', () => {
  it('shows the busy spinner on the Ask Ami button while the model works', async () => {
    let release!: () => void;
    askAmi.mockImplementation(
      () =>
        new Promise<{ ok: true; data: 'ok' }>((resolve) => {
          release = () => resolve({ ok: true, data: 'ok' });
        }),
    );
    renderAnswerArea();
    pressAskAmi();
    // Mid-flight: the button carries the busy state (spinner, disabled,
    // aria-busy) and the label stays.
    const busyButton = container.querySelector<HTMLButtonElement>('button[aria-busy="true"]');
    expect(busyButton).not.toBeNull();
    expect(busyButton?.disabled).toBe(true);
    expect(busyButton?.textContent).toContain(AMI_COPY.askStartingPointAction);
    expect(busyButton?.querySelector('.pg-btn-spinner')).not.toBeNull();
    act(() => release());
  });

  it('keeps the composer usable while Ami works', async () => {
    let release!: () => void;
    askAmi.mockImplementation(
      () =>
        new Promise<{ ok: true; data: 'ok' }>((resolve) => {
          release = () => resolve({ ok: true, data: 'ok' });
        }),
    );
    renderAnswerArea();
    pressAskAmi();
    // The composer opens from the reply bar and stays writable while the
    // ask runs (W-37): open it mid-flight and type.
    const writeReply = [
      ...container.querySelectorAll<HTMLButtonElement>('[data-testid="reply-bar"] button'),
    ].find((candidate) => candidate.textContent?.includes(AMI_COPY.writeReplyAction));
    expect(writeReply).toBeDefined();
    act(() => {
      writeReply?.click();
    });
    const composer = container.querySelector<HTMLTextAreaElement>('textarea');
    expect(composer).not.toBeNull();
    expect(composer?.disabled).toBe(false);
    act(() => {
      composer?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    if (composer) composer.value = 'Still writing while Ami works.';
    expect(composer?.value.length).toBeGreaterThan(0);
    act(() => release());
  });

  it('draws the model-down notice, never the conflict copy, on an outage', async () => {
    askAmi.mockResolvedValue({ ok: true, data: 'model_down' });
    renderAnswerArea();
    pressAskAmi();
    await act(async () => {});
    const notice = container.querySelector('[data-testid="model-down-notice"]');
    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain(MODEL_DOWN.title);
    expect(container.querySelector('[data-testid="conflict-notice"]')).toBeNull();
    expect(container.textContent).not.toContain(AMI_COPY.cantBeDoneTitle);
  });

  it('draws the beside-the-control sentence, never the page boundary, on an unexpected throw (woc_er5)', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    askAmi.mockRejectedValue(new Error('connect ECONNRESET 10.0.0.1:443'));
    renderAnswerArea();
    pressAskAmi();
    await act(async () => {});
    const notice = container.querySelector('[data-testid="action-failed-notice"]');
    expect(notice).not.toBeNull();
    expect(notice?.textContent).toContain(ACTION_FAILED.title);
    expect(notice?.textContent).toContain(ACTION_FAILED.words);
    // The raw error never reaches the screen.
    expect(container.textContent).not.toContain('ECONNRESET');
    // The screen did not crash: the reply bar is still up, and the
    // composer still opens (W-37's usable composer).
    expect(container.querySelector('[data-testid="reply-bar"]')).not.toBeNull();
    const writeReply = [
      ...container.querySelectorAll<HTMLButtonElement>('[data-testid="reply-bar"] button'),
    ].find((candidate) => candidate.textContent?.includes(AMI_COPY.writeReplyAction));
    expect(writeReply).toBeDefined();
    act(() => {
      writeReply?.click();
    });
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });
});
