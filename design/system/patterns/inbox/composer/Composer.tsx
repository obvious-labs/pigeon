import { Button } from '../../../components/Button';
import './composer.css';

/** The reply composer: a labelled textarea with one filled button to send. */
export interface ReplyComposerProps {
  kind: 'reply';
  /** The label above the field, e.g. "Your reply to Nell". */
  label: string;
  id: string;
  /** The draft the field starts with. */
  defaultValue?: string;
  /** A status line above the field, e.g. the paused refusal (handoff.html). */
  notice?: string;
  /** Who the reply sends as, e.g. "Sends from Wren, not from Ami.". */
  note: string;
  /** The send button's label, e.g. "Send". */
  sendLabel: string;
  /** The Ask Ami act beside send; disabled while the hole pauses Ami,
   * busy (spinner) while the model round trip runs (woc_er4). */
  ask?: { label: string; disabled?: boolean; busy?: boolean; onClick?: () => void };
  cancelLabel?: string;
  onCancel?: () => void;
  onSend?: () => void;
}

/** The flock-update composer: a labelled textarea and what each person gets. */
export interface UpdateComposerProps {
  kind: 'update';
  /** The composer's heading, e.g. "Write an update to all 41". */
  title: string;
  id: string;
  defaultValue: string;
  /** What each person gets: the label, the subject line, the body, and one meta line. */
  preview: { label: string; subject: string; body: string; meta: string };
  /** The send button's label, e.g. "Send to 41 people". */
  sendLabel: string;
  /** The secondary action next to send, e.g. "Cancel". */
  cancelLabel?: string;
  onSend?: () => void;
}

export type ComposerProps = ReplyComposerProps | UpdateComposerProps;

/**
 * Writing a reply or a flock update.
 * Cut from design/prototypes/answer.html (#inbox-take-over) and
 * design/prototypes/flock.html (#flock-write-update).
 */
export function Composer(props: ComposerProps) {
  if (props.kind === 'reply') {
    const {
      label,
      id,
      defaultValue,
      notice,
      note,
      sendLabel,
      ask,
      cancelLabel,
      onCancel,
      onSend,
    } = props;
    return (
      <div className="pg-composer" data-testid="composer">
        <label htmlFor={id}>
          <b>{label}</b>
        </label>
        {notice ? (
          <p className="pg-notice" role="status">
            {notice}
          </p>
        ) : null}
        <textarea id={id} className="pg-grow" rows={6} defaultValue={defaultValue} />
        <div className="pg-composer-actions">
          <span className="pg-composer-note">{note}</span>
          <div className="pg-composer-buttons">
            <Button onClick={onSend}>{sendLabel}</Button>
            {ask ? (
              <Button tone="secondary" disabled={ask.disabled} busy={ask.busy} onClick={ask.onClick}>
                {ask.label}
              </Button>
            ) : null}
            {cancelLabel ? (
              <Button tone="quiet" onClick={onCancel}>
                {cancelLabel}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
  const { title, id, defaultValue, preview, sendLabel, cancelLabel, onSend } = props;
  return (
    <form className="pg-composer" noValidate aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="pg-t-heading">
        {title}
      </h3>
      <textarea id={id} className="pg-input" rows={4} aria-label="Your update" defaultValue={defaultValue} />
      <div className="fl-preview">
        <p className="pg-t-label">{preview.subject}</p>
        <p className="fl-preview-subject">From Wren Castellanos, in their own thread</p>
        <p className="fl-preview-body">{preview.body}</p>
        <p className="pg-t-meta">{preview.meta}</p>
      </div>
      <div className="fl-stack">
        <Button onClick={onSend}>{sendLabel}</Button>
        {cancelLabel ? (
          <Button tone="quiet" onClick={onSend}>
            {cancelLabel}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
