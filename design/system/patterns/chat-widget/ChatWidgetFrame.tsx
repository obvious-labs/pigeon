import type { FormEvent, KeyboardEvent, ReactNode } from 'react';
import { buttonClass } from '../../components/Button';
import { fieldClass } from '../../components/Field';
import './chat-widget.css';

/**
 * W-5: Enter sends and Shift+Enter adds a line — every chat box's rule.
 * Pure so the keydown policy is pinned by test, not by markup.
 */
export function composerEnterSends(key: string, shiftKey: boolean): boolean {
  return key === 'Enter' && !shiftKey;
}

export interface ChatWidgetFrameProps {
  /** The agent's name in the dark header. */
  title: string;
  /** The one-line promise under the name. */
  tagline: string;
  /** The chat log: bubbles, the intro, or both. */
  children: ReactNode;
  /**
   * Reserved space below the log, outside its scroll: a panel that must stay
   * visible while the trail scrolls, e.g. the visitor's email-capture form.
   * Content here never overdraws the log and never scrolls away with it.
   */
  panel?: ReactNode;
  /**
   * A transient status line (the reply toast), rendered outside the log
   * with role="status" so screen readers announce it once. Never scrolls
   * with the trail and never overdraws the log.
   */
  toast?: ReactNode;
  /** Extra buttons above the composer, e.g. "Talk to a person". */
  actions?: ReactNode;
  /** Label on the send button. */
  sendLabel?: string;
  /** Where the widget lives, for the section's accessible name. */
  label?: string;
  onClose?: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}

/** The composer's Enter keydown: send on Enter, newline on Shift+Enter (W-5). */
function composerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
  if (!composerEnterSends(event.key, event.shiftKey)) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

/**
 * The customer-facing chat window on Bird Seed.
 * Cut from design/prototypes/customer.html (#chat-widget,
 * #chat-widget-conversation).
 */
export function ChatWidgetFrame({
  title,
  tagline,
  children,
  panel,
  toast,
  actions,
  sendLabel = 'Send',
  label = 'Chat with Bird Seed',
  onClose,
  onSubmit,
}: ChatWidgetFrameProps) {
  return (
    <section className="pg-widget pg-widget-fill" aria-label={label}>
      <div className="pg-widget-hd">
        <button
          type="button"
          className="pg-widget-close"
          aria-label="Close chat"
          onClick={onClose}
        >
          ×
        </button>
        <b>{title}</b>
        <span>{tagline}</span>
      </div>
      {/* tabIndex=0: the body is the transcript's scroll container, and a
          scrollable region with no focusable content is unreachable by
          keyboard (axe scrollable-region-focusable, the #344 walk's one
          not-met-yet row). The label names it on the log role. */}
      <div
        className="pg-widget-body"
        role="log"
        aria-live="polite"
        aria-label="Chat transcript"
        tabIndex={0}
      >
        {children}
      </div>
      {panel}
      {toast}
      {actions ? <div className="pg-widget-actions">{actions}</div> : null}
      <form className="pg-widget-form" onSubmit={onSubmit}>
        <div className={fieldClass('sm')}>
          <textarea
            className="pg-input"
            aria-label="Write a message"
            rows={1}
            maxLength={2000}
            onKeyDown={composerKeyDown}
          />
        </div>
        <button className={buttonClass()} type="submit">
          {sendLabel}
        </button>
      </form>
    </section>
  );
}
