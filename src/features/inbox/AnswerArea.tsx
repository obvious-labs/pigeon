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
import { useRouter } from 'next/navigation';
import { AmiChecked } from '@design/patterns/inbox/ami-checked/AmiChecked';
import { AmiDraft } from '@design/patterns/inbox/ami-draft/AmiDraft';
import { AmiWaiting } from '@design/patterns/inbox/ami-waiting/AmiWaiting';
import { Composer } from '@design/patterns/inbox/composer/Composer';
import { Button } from '@design/components/Button';
import { AMI_COPY } from '@/core/ami/copy';
import { SESSION_ENDED, ACTION_FAILED } from '@/core/shared/error-words';
import { actionOk, type ActionResult } from '@/core/shared/action-result';
import { runAction } from '@/core/shared/run-action';
import type { DraftCardView, EvidenceView, LoopInView } from './view';
import type { HumanReplyView } from './view';
import type { AnswerActionOutcome } from './actions';
import {
  approveDraftAction,
  askAmiAction,
  editDraftAction,
  loopInTeammateAction,
  moveConversationAction,
  retryDraftAction,
  sendDraftAsPersonAction,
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
  /** The conversation carries Ami's handoff note — the Needs-a-human states
   * drawn in handoff.html: the reply bar with Write the reply and the
   * composer closed by default, not the answer screen's open composer. */
  handoff: boolean;
  /** The holes the low-confidence Move can offer (W-25). */
  moveTargets: { id: string; name: string }[];
  /** Who the reply addresses — the customer's first name, or the chat
   *  visitor's whole name (W-5) — for the composer's label. */
  replyAddressee: string;
  /** The signed-in person's first name, for the composer's note. */
  personFirstName: string;
  /** The open hole's name, for the sent-by status line (W-39). */
  holeName: string;
  /** The human reply that went out, for the chip and status line (W-39). */
  humanReply: HumanReplyView | null;
  /** The customer's newest word is still unanswered (todo_bWWWRJr7): the
   * reply bar re-opens on it, whatever was sent before. */
  customerSpokeLast: boolean;
  /** Ami's suggested teammate and the recorded loop-ins (W-38). */
  loopIn: LoopInView | null;
}

/**
 * Whether this thread's answer surface is open to the person: no card is
 * showing, the last card is their own sent reply (W-39 keeps the reply
 * bar up after a person replies), or the customer spoke last and their
 * newest word is still unanswered (todo_bWWWRJr7 — a follow-up after a
 * person's reply re-opens the surface; the state follows who spoke last,
 * never "was a reply ever sent"). One predicate for the reply bar AND the
 * composer (defect 9): W-39 kept the bar up after a person's reply but
 * the composer still keyed on `!card`, so Write the reply hid the bar and
 * no textarea ever rendered — a person could not send a second reply.
 */
export function personCanReply(card: DraftCardView | null, customerSpokeLast = false): boolean {
  if (customerSpokeLast) {
    // An unanswered customer message re-opens the surface — except while
    // a send is in flight (the undo window owns the screen until it
    // lands) or Ami's draft awaits the person's act.
    return card?.kind !== 'sending' && card?.kind !== 'ready';
  }
  return !card || (card.kind === 'sent' && card.sentBy === 'user');
}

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
  handoff,
  moveTargets,
  replyAddressee,
  personFirstName,
  holeName,
  humanReply,
  customerSpokeLast,
  loopIn,
}: AnswerAreaProps) {
  const [pending, setPending] = useState(false);
  // Ask Ami is the one act with a genuinely long wait (the model round
  // trip): while it runs and nothing of the answer has arrived, the
  // waiting pattern shows the progress (design-system change order rev 10).
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [modelDown, setModelDown] = useState(false);
  // A-15: the two refusals that used to be silent — a late Undo and an
  // over-cap refund — each get their own notice (Q-4).
  const [tooLate, setTooLate] = useState(false);
  const [refundOverCap, setRefundOverCap] = useState(false);
  // woc_er5: an action that threw unexpectedly (a bug, a dropped request)
  // answers with the one shared beside-the-control sentence — never the
  // page boundary, never the conflict copy.
  const [actionFailed, setActionFailed] = useState(false);
  // AL-1: the Draft only refusal — the approve tap cannot send Ami's
  // draft there, and the notice says what does.
  const [draftOnlySend, setDraftOnlySend] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const router = useRouter();
  // A composer send that threw (a session that ended mid-compose): the
  // notice's words come from SESSION_ENDED, and the draft stays in the
  // field because the composer never unmounts on failure.
  const [sendNotice, setSendNotice] = useState(false);
  const editBodyRef = useRef<HTMLTextAreaElement>(null);
  const composerId = `pg-composer-${conversationId}`;

  // The undo countdown derives from the persisted deadline (OD10-09): the
  // server hands over the instant the undo window closes, and every tick
  // re-derives the seconds against the client's own clock — a slow render
  // or a background tab cannot make the count drift the way mirrored
  // seconds did. The server-computed seed only paints the first frame,
  // before the client has read its clock (a serialized value, so the
  // server HTML and the first client paint agree).
  const deadlineMs =
    card?.kind === 'sending' && card.undoDeadline !== null ? Date.parse(card.undoDeadline) : null;
  const [seedSeconds, setSeedSeconds] = useState<number | null>(
    card?.kind === 'sending' ? card.undoSeconds : null,
  );
  const [now, setNow] = useState<number | null>(null);

  // An approve re-renders this component in place, and useState keeps the
  // ready state's null — resync the seed from every card the server hands
  // over.
  useEffect(() => {
    setSeedSeconds(card?.kind === 'sending' ? card.undoSeconds : null);
  }, [card]);

  useEffect(() => {
    if (deadlineMs === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadlineMs]);

  const undoSeconds =
    deadlineMs !== null && now !== null
      ? Math.max(0, Math.ceil((deadlineMs - now) / 1000))
      : seedSeconds;

  const undoing = card?.kind === 'sending' && undoSeconds !== null && undoSeconds > 0;

  // The dispatch happens server-side (the cron or the page's flush); once
  // the countdown lands, refresh the server components to fetch the true
  // state instead of guessing — a router refresh, not a window reload
  // (OD10-09).
  useEffect(() => {
    if (undoing || undoSeconds !== 0) return;
    const refresh = setTimeout(() => router.refresh(), 3000);
    return () => clearTimeout(refresh);
  }, [undoing, undoSeconds, router]);

  async function run(
    action: () => Promise<ActionResult<AnswerActionOutcome>>,
    kind: 'act' | 'ask' = 'act',
  ): Promise<AnswerActionOutcome> {
    setPending(true);
    setAsking(kind === 'ask');
    try {
      // woc_er5: the shared runner turns an unexpected throw into the one
      // beside-the-control sentence; the action's own envelope (the
      // outcome union, or a refusal) rides through untouched.
      const result = await runAction(action);
      if (!result.ok) {
        setActionFailed(true);
        return 'not_found';
      }
      const outcome = result.data;
      if (outcome === 'cant_be_done') setConflict(true);
      if (outcome === 'model_down') setModelDown(true);
      // A-15: a late Undo and a refused over-cap refund are answers the
      // person reads, never silence (Q-4).
      if (outcome === 'too_late') setTooLate(true);
      if (outcome === 'refund_over_cap') setRefundOverCap(true);
      // AL-1: the Draft only refusal — the approve tap cannot send Ami's
      // draft there, and the notice says what does.
      if (outcome === 'draft_only') setDraftOnlySend(true);
      if (outcome === 'ok') {
        setConflict(false);
        setModelDown(false);
        setTooLate(false);
        setRefundOverCap(false);
        setDraftOnlySend(false);
        setSendNotice(false);
        setActionFailed(false);
        setEditing(false);
        setComposerOpen(false);
      }
      return outcome;
    } finally {
      setPending(false);
      setAsking(false);
    }
  }

  function draftActions(draftId: string, failed: boolean, draftOnly = false) {
    // Build-owner directive (Dec 10 2026): the primary action sits rightmost
    // in every action row, secondary actions to its left. Cancel first keeps
    // the tab order the row always had.
    // AL-1: a Draft only hole never sends Ami's words on an approve tap —
    // the person sends the draft AS THEMSELVES (sendDraftAsPerson), so the
    // row's primary is Send, not Approve and send. The server refuses the
    // Ami send too (approveDraftForSend, retryFailedDraft), so the card and
    // the actions agree — and a failed draft offers Send, never Try again,
    // which would re-enter the send path as Ami.
    const sendAsPerson = (
      <Button
        onClick={() => {
          // The refund checkbox is the person's tick (W-29); read it at
          // click time from the draft card AmiDraft rendered.
          const tick = document.querySelector<HTMLInputElement>(
            '[data-testid="draft-card"] input[type=checkbox]',
          )?.checked;
          void run(() => sendDraftAsPersonAction({ draftId, refundApproved: tick ?? false }));
        }}
      >
        {AMI_COPY.sendAction}
      </Button>
    );
    return editing ? (
      <>
        <Button tone="secondary" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            const next = editBodyRef.current?.value.trim();
            if (next) void run(() => editDraftAction({ draftId, body: next }));
          }}
        >
          Save
        </Button>
      </>
    ) : (
      <>
        <Button tone="secondary" onClick={() => setEditing(true)}>
          {AMI_COPY.editAction}
        </Button>
        <Button tone="secondary" onClick={() => void run(() => takeOverAction({ draftId }))}>
          {AMI_COPY.takeOverAction}
        </Button>
        {failed && !draftOnly ? (
          <Button tone="secondary" onClick={() => void run(() => retryDraftAction({ draftId }))}>
            {AMI_COPY.retryAction}
          </Button>
        ) : null}
        {draftOnly ? (
          sendAsPerson
        ) : (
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
        )}
      </>
    );
  }

  // W-39: after a person's reply has gone out, the reply bar stays up so
  // they can write again; the sent-by line under it says where things
  // stand. todo_bWWWRJr7: the bar also re-opens when the customer spoke
  // last — a follow-up after a person's reply must be answerable.
  const showReplyBar = personCanReply(card, customerSpokeLast) && !composerOpen && !paused;
  const refundNotice = card?.kind === 'sent' ? card.refundNotice : null;
  const takenCard = card?.kind === 'taken' ? card : null;

  // W-38: the loop-in act — offered while Ami suggested someone and nobody
  // has been looped in yet; the recorded act is the whole effect.
  const loopedIn = (loopIn?.loopedFirstNames.length ?? 0) > 0;
  const loopInButton =
    loopIn?.suggestedFirstName && !loopedIn ? (
      <Button tone="quiet" onClick={() => void run(() => loopInTeammateAction({ conversationId }))}>
        {AMI_COPY.loopInAction(loopIn.suggestedFirstName)}
      </Button>
    ) : null;

  function sendComposer() {
    return () => {
      void run(async () => {
        const field = document.getElementById(composerId) as HTMLTextAreaElement | null;
        const body = field?.value.trim() ?? '';
        if (!body) return actionOk('not_found');
        try {
          return await sendReplyAction({ conversationId, body });
        } catch (error) {
          // A session that ends mid-compose throws here (woc_er6): say the
          // pattern's three parts and keep the draft in the field. A
          // framework redirect is not a failure — rethrow it so the
          // router still navigates.
          const digest =
            typeof error === 'object' && error !== null && 'digest' in error
              ? String((error as { digest: unknown }).digest)
              : '';
          if (digest.startsWith('NEXT_REDIRECT')) throw error;
          console.warn('composer send failed.', error);
          setSendNotice(true);
          return actionOk('not_found');
        }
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
        <div data-testid="evidence-card">
          <AmiChecked title={evidence.title} rows={evidence.rows} />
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
                      return actionOk('ok');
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

      {paused && !handoff && !card ? (
        <PlainNotice title="Ami is paused" words={AMI_COPY.pausedNote} />
      ) : null}

      {card?.kind === 'paused' ? (
        <div className="pg-draft" data-testid="draft-paused">
          <div className="pg-draft-hd">
            <b>Ami&rsquo;s draft</b>
            <span className="pg-msg-time">{card.setting}</span>
          </div>
          <p className="pg-draft-note">{AMI_COPY.pausedNote}</p>
        </div>
      ) : null}

      {actionFailed ? (
        <p className="pg-notice" role="alert" data-testid="action-failed-notice">
          <b>{ACTION_FAILED.title}</b> {ACTION_FAILED.words}
        </p>
      ) : null}

      {conflict ? (
        <p className="pg-notice" role="alert" data-testid="conflict-notice">
          <b>{AMI_COPY.cantBeDoneTitle}</b> {AMI_COPY.cantBeDoneWords}
        </p>
      ) : null}

      {modelDown ? (
        <p className="pg-notice" role="alert" data-testid="model-down-notice">
          <b>{AMI_COPY.modelDownTitle}</b> {AMI_COPY.modelDownWords}
        </p>
      ) : null}

      {tooLate ? (
        <p className="pg-notice" role="alert" data-testid="too-late-notice">
          <b>{AMI_COPY.tooLateTitle}</b> {AMI_COPY.tooLateWords}
        </p>
      ) : null}

      {refundOverCap ? (
        <p className="pg-notice" role="alert" data-testid="refund-over-cap-notice">
          <b>{AMI_COPY.refundOverCapTitle}</b> {AMI_COPY.refundOverCapWords}
        </p>
      ) : null}

      {draftOnlySend ? (
        <p className="pg-notice" role="alert" data-testid="draft-only-notice">
          <b>{AMI_COPY.draftOnlySendTitle}</b> {AMI_COPY.draftOnlySendWords}
        </p>
      ) : null}

      {/* While Ami works on the ask and nothing of the answer has arrived,
          the waiting card shows the progress in the draft's place. */}
      {asking && !card ? <AmiWaiting /> : null}

      {sendNotice ? (
        <p className="pg-notice" role="alert" data-testid="session-notice">
          <b>{SESSION_ENDED.title}</b> {SESSION_ENDED.words}{' '}
          <a href="/sign-in" className="pg-notice-link">
            {SESSION_ENDED.action}
          </a>
        </p>
      ) : null}

      {card && (card.kind === 'ready' || card.kind === 'failed') ? (
        <div data-testid="draft-card">
          {card.kind === 'failed' ? (
            <p className="pg-notice" role="alert">
              {/* W-39: the notice carries the connector's own reason. */}
              <b>{AMI_COPY.notSentTitle}</b> {card.notSentWords}
            </p>
          ) : null}
          <AmiDraft
            title={card.heading}
            status={card.setting}
            body={card.body}
            approve={card.refundOffer ?? undefined}
            approveChecked={card.approveChecked}
            actions={draftActions(card.draftId, card.kind === 'failed', card.draftOnly ?? false)}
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
          {/* W-39: the banner reflects what is really going out — the refund
              words only when a refund rides this send. */}
          <b>{card.title}</b>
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
              // W-27 (the Dec 10 dogfood walk, defect 2): the composer opens EMPTY — the
              // person writes their own reply; the set-aside draft keeps
              // Ami's words on its row.
              defaultValue={takenCard.composer.body}
              note={takenCard.composer.note}
              sendLabel="Send"
              onSend={sendComposer()}
            />
          ) : null}
        </div>
      ) : null}

      {card?.kind === 'paused' || (paused && !handoff && !card) ? (
        <Composer
          kind="reply"
          label={AMI_COPY.composerLabel(replyAddressee)}
          id={composerId}
          note={AMI_COPY.pausedNote}
          sendLabel="Send"
          onSend={sendComposer()}
        />
      ) : null}

      {paused && !composerOpen && personCanReply(card, customerSpokeLast) ? (
        handoff ? (
          // W-37: the handoff screen's reply bar — the prototype's default
          // state (handoff.html). Write the reply opens the composer; Ask
          // Ami stays honestly disabled while the hole pauses Ami, and the
          // bar hides while the composer is open (the write state).
          // todo_bWWWRJr7: the bar stays up (or re-opens) whenever the
          // person can reply — a customer follow-up after a person's
          // reply draws it again, beside the sent-by line exactly as the
          // prototype's sent-by-wren state draws them together.
          <div className="pg-reply-bar" role="status" data-testid="reply-bar">
            <Button onClick={() => setComposerOpen(true)}>{AMI_COPY.writeReplyAction}</Button>
            <Button tone="secondary" disabled>
              {AMI_COPY.askStartingPointAction}
            </Button>
            {loopInButton}
          </div>
        ) : (
          // W-28: the paused reply bar on the answer screen — Ask Ami is
          // visibly disabled (the hole pauses Ami). A stale click still
          // lands the conflict notice.
          <div className="pg-reply-bar" data-testid="reply-bar-paused">
            <Button tone="secondary" disabled>
              {AMI_COPY.askStartingPointAction}
            </Button>
            {loopInButton}
          </div>
        )
      ) : null}

      {loopedIn && loopIn ? (
        <p className="pg-t-meta" data-testid="looped-in-line">
          {AMI_COPY.loopedInLine(loopIn.loopedFirstNames[0] ?? '')}
        </p>
      ) : null}

      {humanReply && personCanReply(card, customerSpokeLast) ? (
        <p className="pg-t-meta" data-testid="sent-by-line">
          {AMI_COPY.sentByLine(humanReply.who, humanReply.time, holeName)}
        </p>
      ) : null}

      {personCanReply(card, customerSpokeLast) && composerOpen ? (
        <Composer
          kind="reply"
          label={AMI_COPY.composerLabel(replyAddressee)}
          id={composerId}
          note={AMI_COPY.composerNote(personFirstName)}
          notice={paused && handoff ? AMI_COPY.pausedNote : undefined}
          sendLabel={paused && handoff ? AMI_COPY.handoffSendAction : 'Send'}
          ask={
            handoff
              ? {
                  label: AMI_COPY.askStartingPointAction,
                  disabled: paused,
                  // woc_er4: the spinner rides the library Button's busy
                  // prop while the model round trip runs.
                  busy: asking,
                  onClick: () => void run(() => askAmiAction({ conversationId }), 'ask'),
                }
              : undefined
          }
          cancelLabel={handoff ? AMI_COPY.cancelAction : undefined}
          onCancel={() => setComposerOpen(false)}
          onSend={sendComposer()}
        />
      ) : null}

      {showReplyBar ? (
        <div className="pg-reply-bar" role="status" data-testid="reply-bar">
          <Button onClick={() => setComposerOpen(true)}>{AMI_COPY.writeReplyAction}</Button>
          <Button
            tone="secondary"
            busy={asking}
            onClick={() => void run(() => askAmiAction({ conversationId }), 'ask')}
          >
            {AMI_COPY.askStartingPointAction}
          </Button>
          {loopInButton}
        </div>
      ) : null}
    </div>
  );
}
