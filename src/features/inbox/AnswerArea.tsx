'use client';

/**
 * The answer-work area under the thread (T4): the evidence card of what Ami
 * checked (W-22), the draft with its approve/edit/take-over actions (W-23),
 * the sent/undo banner and its countdown (W-24, W-26), the refund-done
 * notice, the failed send with Try again (W-31), the taken-over composer
 * (W-27), the low-confidence notice with Move (W-25) and the pause note for
 * holes Ami may not act in (W-28). Drawn in design/prototypes/answer.html.
 */
import { useEffect, useRef, useState } from 'react';
import { AmiDraft } from '../../../design/system/patterns/inbox/ami-draft/AmiDraft';
import { Composer } from '../../../design/system/patterns/inbox/composer/Composer';
import { Button } from '../../../design/system/components/Button';
import { AMI_COPY } from '@/core/ami/copy';
import type { DraftCardView, EvidenceView } from './view';
import {
  approveDraftAction,
  askAmiAction,
  editDraftAction,
  moveConversationAction,
  retryDraftAction,
  sendReplyAction,
  takeOverAction,
  undoDraftAction,
} from './actions';

export interface AnswerAreaProps {
  conversationId: string;
  evidence: EvidenceView | null;
  card: DraftCardView | null;
  lowConfidence: { words: string } | null;
  /** A hole at Never Ami or No reply: Ami is paused for the whole hole (W-28). */
  paused: boolean;
  /** The holes the low-confidence Move can offer (W-25). */
  moveTargets: { id: string; name: string }[];
  /** The customer's first name, for the composer's label. */
  customerFirstName: string;
  /** The signed-in person's first name, for the composer's note. */
  personFirstName: string;
}

type Outcome = 'ok' | 'not_found' | 'cant_be_done' | 'too_late';

/** A plain notice card under the thread (the prototype's pg-plain-notice). */
function PlainNotice({ title, words }: { title: string; words: string }) {
  return (
    <div className="pg-card pg-plain-notice">
      <b>{title}</b>
      <span>{words}</span>
    </div>
  );
}

export function AnswerArea({
  conversationId,
  evidence,
  card,
  lowConfidence,
  paused,
  moveTargets,
  customerFirstName,
  personFirstName,
}: AnswerAreaProps) {
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  // The undo countdown lives client-side; at zero the banner loses its Undo
  // and a refresh picks up the sent state once the cron has dispatched.
  const [undoSeconds, setUndoSeconds] = useState<number | null>(
    card?.kind === 'sending' ? card.undoSeconds : null,
  );
  const editBodyRef = useRef<HTMLTextAreaElement>(null);
  const composerId = `pg-composer-${conversationId}`;

  // An approve re-renders this component in place, and useState keeps the
  // ready state's null — resync the countdown from every card the server
  // hands over (each render recomputes it from the deadline, so this is
  // also the drift correction while the local interval ticks).
  useEffect(() => {
    setUndoSeconds(card?.kind === 'sending' ? card.undoSeconds : null);
  }, [card]);

  const undoing = card?.kind === 'sending' && undoSeconds !== null && undoSeconds > 0;

  useEffect(() => {
    if (!undoing) return;
    const timer = setInterval(() => {
      setUndoSeconds((seconds) => (seconds === null ? null : Math.max(0, seconds - 1)));
    }, 1000);
    return () => clearInterval(timer);
  }, [undoing]);

  // The dispatch happens server-side (the cron or the page's flush); once
  // the countdown lands, fetch the true state instead of guessing.
  useEffect(() => {
    if (undoing || undoSeconds !== 0) return;
    const refresh = setTimeout(() => window.location.reload(), 3000);
    return () => clearTimeout(refresh);
  }, [undoing, undoSeconds]);

  async function run(action: () => Promise<Outcome>): Promise<Outcome> {
    setPending(true);
    try {
      const outcome = await action();
      if (outcome === 'cant_be_done') setConflict(true);
      if (outcome === 'ok') {
        setConflict(false);
        setEditing(false);
        setComposerOpen(false);
      }
      return outcome;
    } finally {
      setPending(false);
    }
  }

  function draftActions(draftId: string, failed: boolean) {
    return editing ? (
      <>
        <Button
          onClick={() => {
            const next = editBodyRef.current?.value.trim();
            if (next) void run(() => editDraftAction({ draftId, body: next }));
          }}
        >
          Save
        </Button>
        <Button tone="secondary" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </>
    ) : (
      <>
        <Button
          onClick={() => {
            // The refund checkbox is the person's tick (W-29); read it at
            // click time from the draft card AmiDraft rendered.
            const tick = document.querySelector<HTMLInputElement>(
              '[data-testid="draft-card"] input[type=checkbox]',
            )?.checked;
            void run(() => approveDraftAction({ draftId, refundApproved: tick ?? false }));
          }}
        >
          {AMI_COPY.approveAction}
        </Button>
        <Button tone="secondary" onClick={() => setEditing(true)}>
          {AMI_COPY.editAction}
        </Button>
        <Button tone="secondary" onClick={() => void run(() => takeOverAction({ draftId }))}>
          {AMI_COPY.takeOverAction}
        </Button>
        {failed ? (
          <Button tone="secondary" onClick={() => void run(() => retryDraftAction({ draftId }))}>
            {AMI_COPY.retryAction}
          </Button>
        ) : null}
      </>
    );
  }

  const showReplyBar = !card && !composerOpen && !paused;
  const refundNotice = card?.kind === 'sent' ? card.refundNotice : null;
  const takenCard = card?.kind === 'taken' ? card : null;

  function sendComposer() {
    return () => {
      void run(async () => {
        const field = document.getElementById(composerId) as HTMLTextAreaElement | null;
        const body = field?.value.trim() ?? '';
        if (!body) return 'not_found';
        return sendReplyAction({ conversationId, body });
      });
    };
  }

  return (
    <div
      className="pg-answer-area"
      role="region"
      aria-label="Ami's answer work"
      aria-busy={pending}
    >
      {evidence ? (
        <div className="pg-card pg-card--evidence" data-testid="evidence-card">
          <p className="pg-checked-title">{evidence.title}</p>
          <dl className="pg-checked">
            {evidence.rows.map((row) => (
              <div key={row.text}>
                <dt>{row.source}</dt>
                <dd>{row.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {lowConfidence && !card ? (
        <div className="pg-card pg-plain-notice" data-testid="low-confidence">
          <b>{AMI_COPY.lowConfidenceTitle}</b>
          <span>{lowConfidence.words}</span>
          <div>
            {moveTargets.length > 0 ? (
              <select
                aria-label="Move to"
                className="pg-select"
                onChange={(event) => {
                  const pigeonholeId = event.target.value;
                  if (pigeonholeId) {
                    void run(async () => {
                      // The move redirects to the new hole's conversation page.
                      await moveConversationAction({ conversationId, pigeonholeId });
                      return 'ok' as const;
                    });
                  }
                }}
                defaultValue=""
              >
                <option value="" disabled>
                  Move to
                </option>
                {moveTargets.map((hole) => (
                  <option key={hole.id} value={hole.id}>
                    {hole.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>
      ) : null}

      {paused && !card ? <PlainNotice title="Ami is paused" words={AMI_COPY.pausedNote} /> : null}

      {card?.kind === 'paused' ? (
        <div className="pg-draft" data-testid="draft-paused">
          <div className="pg-draft-hd">
            <b>Ami's draft</b>
            <span className="pg-msg-time">{card.setting}</span>
          </div>
          <p className="pg-draft-note">{AMI_COPY.pausedNote}</p>
        </div>
      ) : null}

      {conflict ? (
        <p className="pg-notice" role="alert" data-testid="conflict-notice">
          <b>{AMI_COPY.cantBeDoneTitle}</b> {AMI_COPY.cantBeDoneWords}
        </p>
      ) : null}

      {card && (card.kind === 'ready' || card.kind === 'failed') ? (
        <div data-testid="draft-card">
          {card.kind === 'failed' ? (
            <p className="pg-notice" role="alert">
              <b>{AMI_COPY.notSentTitle}</b> {AMI_COPY.notSentWords}
            </p>
          ) : null}
          <AmiDraft
            status={card.setting}
            body={card.body}
            approve={card.refundOffer ?? undefined}
            approveChecked={card.approveChecked}
            actions={draftActions(card.draftId, card.kind === 'failed')}
          />
          {editing ? (
            <textarea
              ref={editBodyRef}
              className="pg-draft-edit"
              defaultValue={card.body}
              rows={6}
            />
          ) : null}
        </div>
      ) : null}

      {card?.kind === 'sending' ? (
        <div className="pg-sent" data-testid="sent-undo-card">
          <b>{AMI_COPY.sentBanner}</b>
          {undoing ? (
            <div className="pg-sent-actions">
              <Button
                tone="secondary"
                onClick={() => void run(() => undoDraftAction({ draftId: card.draftId }))}
              >
                {AMI_COPY.undoLabel(undoSeconds ?? 0)}
              </Button>
            </div>
          ) : null}
          <p className="pg-sent-body">{card.body}</p>
        </div>
      ) : null}

      {refundNotice ? <PlainNotice title={refundNotice.title} words={refundNotice.words} /> : null}

      {takenCard ? (
        <div data-testid="taken-over">
          <p className="pg-taken-over">{takenCard.line}</p>
          {takenCard.composer ? (
            <Composer
              kind="reply"
              label={takenCard.composer.label}
              id={composerId}
              note={takenCard.composer.note}
              sendLabel="Send"
              onSend={sendComposer()}
            />
          ) : null}
        </div>
      ) : null}

      {card?.kind === 'paused' || (paused && !card) ? (
        <Composer
          kind="reply"
          label={AMI_COPY.composerLabel(customerFirstName)}
          id={composerId}
          note={AMI_COPY.pausedNote}
          sendLabel="Send"
          onSend={sendComposer()}
        />
      ) : null}

      {paused ? (
        <div className="pg-sent-actions">
          <Button tone="secondary" onClick={() => void run(() => askAmiAction({ conversationId }))}>
            {AMI_COPY.askStartingPointAction}
          </Button>
        </div>
      ) : null}

      {!card && composerOpen ? (
        <Composer
          kind="reply"
          label={AMI_COPY.composerLabel(customerFirstName)}
          id={composerId}
          note={AMI_COPY.composerNote(personFirstName)}
          sendLabel="Send"
          onSend={sendComposer()}
        />
      ) : null}

      {showReplyBar ? (
        <div className="pg-reply-bar" role="status" data-testid="reply-bar">
          <Button onClick={() => setComposerOpen(true)}>{AMI_COPY.writeReplyAction}</Button>
          <Button tone="secondary" onClick={() => void run(() => askAmiAction({ conversationId }))}>
            {AMI_COPY.askStartingPointAction}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
