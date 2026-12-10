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
    <section
      className="pg-widget"
      aria-label={label}
      style={{
        height: '100%',
        width: '100%',
        maxWidth: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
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
      <div
        className="pg-widget-body"
        role="log"
        aria-live="polite"
        style={{ overflowY: 'auto', flex: '1 1 auto', minHeight: 0 }}
      >
        {children}
      </div>
      {panel}
      {toast}
      {actions ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-2)',
            // Bottom padding matches the row's own top padding (space-3):
            // without it the action buttons sit flush on the composer's
            // border-top, which read as cramped against the panel edge.
            padding: 'var(--space-3) var(--space-4) var(--space-3)',
          }}
        >
          {actions}
        </div>
      ) : null}
      <form
        className="pg-widget-form"
        style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}
        onSubmit={onSubmit}
      >
        <div className={fieldClass('sm')} style={{ flex: '1 1 auto' }}>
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
