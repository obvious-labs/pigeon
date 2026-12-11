'use client';

/**
 * The Connectors page's buttons and dialogs (W-51..W-59), as the connect
 * prototype draws them: manage, disconnect, the Stripe and GitHub
 * permission dialogs, and the chat widget's manage view.
 */
import { useActionState, useEffect, useState, useTransition } from 'react';

import { Button, buttonClass } from '@design/components/Button';
import { Dialog } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import { Notice } from '@design/components/Notice';
import {
  CANCEL_LABEL,
  CLOSE_LABEL,
  CONNECT_AGAIN_LABEL,
  CONNECT_LABEL,
  CONNECTOR_NAMES,
  DISCONNECT_CONFIRM_LABEL,
  DISCONNECT_LABEL,
  DISCONNECT_STOPS_TITLE,
  DISCONNECT_STAYS,
  DISCONNECT_STAYS_TITLE,
  disconnectLead,
  disconnectStopsFor,
  disconnectTitle,
  GITHUB_CONTINUE_LABEL,
  GITHUB_DIALOG_TITLE,
  GITHUB_EXISTING_LABEL,
  GITHUB_EXISTING_NOTE,
  GITHUB_WILL_ASK,
  GITHUB_WILL_ASK_TITLE,
  GMAIL_ADDRESS_HINT,
  GMAIL_ADDRESS_LABEL,
  GMAIL_DIALOG_TITLE,
  MANAGE_LABEL,
  MANAGE_NOTES,
  manageDoesFor,
  manageReadsFor,
  SYNC_NOW_HINT,
  SYNC_NOW_LABEL,
  syncNowDoneWords,
  STRIPE_DIALOG_TITLE,
  STRIPE_KEY_HINT,
  STRIPE_KEY_LABEL,
  STRIPE_STEPS,
  STRIPE_WILL_ASK,
  STRIPE_WILL_ASK_TITLE,
  STRIPE_WILL_NEVER,
  STRIPE_WILL_NEVER_TITLE,
  WIDGET_COPIED,
  WIDGET_COPY_SNIPPET,
  WIDGET_COPIED_NOTICE,
  WIDGET_PROMPTS_LEAD,
  WIDGET_PROMPTS_LABEL,
  WIDGET_PROMPTS_SAVE,
  WIDGET_PROMPTS_TITLE,
  WIDGET_SITES_LEAD,
  WIDGET_SITES_LABEL,
  WIDGET_SITES_SAVE,
  WIDGET_SITES_TITLE,
  WIDGET_SNIPPET_HINT,
  WIDGET_SNIPPET_LABEL,
  WIDGET_SNIPPET_LEAD,
  buildWidgetSnippet,
} from '@/core/connectors/copy';
import type { ConnectorKind } from '@/core/connectors/copy';
import type { ConnectorCardVm } from '@/core/connectors/view';
import type { ActionResult } from '@/core/shared/action-result';
import {
  connectChatWidgetAction,
  connectGmailAction,
  connectGmailWithAddressAction,
  connectGithubAction,
  connectGithubExistingAction,
  connectNotionAction,
  connectSlackAction,
  disconnectAction,
  connectStripeAction,
  type ConnectPayload,
  revokeConnectorAction,
  saveStarterPromptsAction,
  saveWidgetSitesAction,
  syncGmailNowAction,
} from './connector-actions';

/**
 * W-59's checkers' seam: the connect prototype draws no revoke button (access
 * is revoked at the provider), so the only way to reach the Needs-attention
 * state on demand is the revokeConnectorAction server action. A server action
 * no client module references never reaches the build's server-action
 * manifest (the T7 finding: 42 registered actions, none of them this one),
 * so this boundary keeps a reference to it. Checkers reach the
 * Needs-attention state by invoking revokeConnectorAction directly (a POST
 * to the action with kind=<connector kind>); no app code triggers it.
 */
void revokeConnectorAction;

/** Navigates to the provider when the action returns a URL. A refusal draws
 * on the connector card, under the open connect dialog's scrim — the caller's
 * `onError` closes that dialog so the honest error is actually readable
 * (W-56: a misconfigured deployment must not look like a silent no-op). */
function useConnectAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const connect = (action: () => Promise<ActionResult<ConnectPayload>>, onError?: () => void) => {
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        onError?.();
        return;
      }
      if (result.url) window.location.assign(result.url);
      else window.location.reload();
    });
  };
  return { connect, pending, error };
}

/** The dialog open state: which connector's which dialog. */
type OpenDialog = { kind: ConnectorKind; which: 'manage' | 'disconnect' | 'connect' } | null;

/**
 * The Gmail card's Sync now (decision D-04): the person's
 * freshness lever on Vercel Hobby, where the poll runs once a day. The
 * result line states the honest count — never a generic "done" — and a
 * refusal shows the action's plain words on the card, same as connect.
 */
function GmailSyncNow() {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; words: string } | null>(null);
  const sync = () => {
    startTransition(async () => {
      setResult(null);
      const outcome = await syncGmailNowAction();
      if (outcome.ok) {
        setResult({ ok: true, words: syncNowDoneWords(outcome.data.stored) });
      } else {
        setResult({ ok: false, words: outcome.error });
      }
    });
  };
  return (
    <span className="ob-gmail-sync-now">
      <Button tone="quiet" size="sm" disabled={pending} onClick={sync}>
        {SYNC_NOW_LABEL}
      </Button>
      <span className="ob-gmail-sync-hint">{SYNC_NOW_HINT}</span>
      {result ? (
        <span
          className={result.ok ? 'ob-gmail-sync-result' : 'ob-connector-error'}
          role={result.ok ? 'status' : 'alert'}
        >
          {result.words}
        </span>
      ) : null}
    </span>
  );
}

export function ConnectorActions({ card, appUrl }: { card: ConnectorCardVm; appUrl: string }) {
  const [open, setOpen] = useState<OpenDialog>(null);
  const { connect, pending, error } = useConnectAction();

  const directAction = () => {
    if (card.kind === 'gmail') return connectGmailAction();
    if (card.kind === 'slack') return connectSlackAction();
    if (card.kind === 'notion') return connectNotionAction();
    return connectChatWidgetAction();
  };

  const startConnect = () => {
    if (card.kind === 'stripe' || card.kind === 'github') {
      setOpen({ kind: card.kind, which: 'connect' });
      return;
    }
    // The Gmail card asks for the support address in place when the
    // workspace skipped setup — the same field, the same button words as
    // setup step 1 — instead of refusing with a sentence pointing at setup.
    if (card.kind === 'gmail') {
      setOpen({ kind: 'gmail', which: 'connect' });
      return;
    }
    connect(directAction);
  };

  return (
    <div className="ob-connector-actions">
      {card.state === 'connected' ? (
        <>
          <Button
            tone="secondary"
            size="sm"
            disabled={pending}
            onClick={() => setOpen({ kind: card.kind, which: 'manage' })}
          >
            {MANAGE_LABEL}
          </Button>
          {card.kind === 'gmail' ? <GmailSyncNow /> : null}
        </>
      ) : (
        <Button size="sm" disabled={pending} onClick={startConnect}>
          {card.state === 'needs_attention'
            ? CONNECT_AGAIN_LABEL(card.kind)
            : CONNECT_LABEL(card.kind)}
        </Button>
      )}

      {error ? (
        <p className="ob-connector-error" role="alert">
          {error}
        </p>
      ) : null}

      {open?.which === 'manage' ? (
        <ManageDialog
          card={card}
          appUrl={appUrl}
          onClose={() => setOpen(null)}
          onDisconnect={() => setOpen({ kind: card.kind, which: 'disconnect' })}
        />
      ) : null}
      {open?.which === 'disconnect' ? (
        <DisconnectDialog card={card} onClose={() => setOpen(null)} />
      ) : null}
      {open?.which === 'connect' && card.kind === 'stripe' ? (
        <StripeDialog onClose={() => setOpen(null)} />
      ) : null}
      {open?.which === 'connect' && card.kind === 'gmail' ? (
        <GmailAddressDialog onClose={() => setOpen(null)} />
      ) : null}
      {open?.which === 'connect' && card.kind === 'github' ? (
        <GithubDialog
          onClose={() => setOpen(null)}
          onContinue={() => connect(connectGithubAction, () => setOpen(null))}
          onUseExisting={() => connect(connectGithubExistingAction, () => setOpen(null))}
        />
      ) : null}
    </div>
  );
}

/** W-51: the manage dialog. What Ami reads, what Pigeon does, disconnect. */
function ManageDialog({
  card,
  appUrl,
  onClose,
  onDisconnect,
}: {
  card: ConnectorCardVm;
  appUrl: string;
  onClose: () => void;
  onDisconnect: () => void;
}) {
  return (
    <Dialog
      title={`${MANAGE_LABEL} ${CONNECTOR_NAMES[card.kind]}`}
      alert={false}
      onClose={onClose}
      actions={
        <>
          <Button tone="quiet" onClick={onDisconnect}>
            {DISCONNECT_LABEL}
          </Button>
          <Button tone="secondary" onClick={onClose}>
            {CLOSE_LABEL}
          </Button>
        </>
      }
    >
      <div className="ob-connector-dialog-body">
        {card.scopeLine ? <p className="ob-connector-meta">{card.scopeLine}</p> : null}
        {card.connectedMeta ? <p className="ob-connector-meta">{card.connectedMeta}</p> : null}
        <p className="ob-connector-section">{`What Ami reads`}</p>
        <ul>
          {manageReadsFor(card.kind, card.account).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="ob-connector-section">{`What Pigeon does`}</p>
        <ul>
          {manageDoesFor(card.kind, card.account).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {(MANAGE_NOTES[card.kind] ?? []).map((line) => (
          <p key={line} className="ob-connector-note">
            {line}
          </p>
        ))}
        {card.kind === 'chat_widget' ? <WidgetManageBody card={card} appUrl={appUrl} /> : null}
      </div>
    </Dialog>
  );
}

/** W-58: the disconnect dialog, What stops and What stays. The gate's
 * refusal (B2) draws in place under the body — the dialog stays open, the
 * member reads the words, and the page does not reload on a no-op. */
function DisconnectDialog({ card, onClose }: { card: ConnectorCardVm; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [refusal, setRefusal] = useState<string | null>(null);
  const disconnect = () => {
    startTransition(async () => {
      setRefusal(null);
      const formData = new FormData();
      formData.set('kind', card.kind);
      const result = await disconnectAction(formData);
      if (!result.ok) {
        setRefusal(result.error);
        return;
      }
      window.location.reload();
    });
  };
  return (
    <Dialog
      title={disconnectTitle(card.kind)}
      alert
      actions={
        <>
          <Button tone="quiet" onClick={onClose}>{`Keep ${CONNECTOR_NAMES[card.kind]}`}</Button>
          <Button disabled={pending} onClick={disconnect}>
            {DISCONNECT_CONFIRM_LABEL(card.kind)}
          </Button>
        </>
      }
    >
      <div className="ob-connector-dialog-body">
        <p>{disconnectLead(card.kind, card.account)}</p>
        <p className="ob-connector-section">{DISCONNECT_STOPS_TITLE}</p>
        <ul>
          {disconnectStopsFor(card.kind, card.account).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="ob-connector-section">{DISCONNECT_STAYS_TITLE}</p>
        <ul>
          {DISCONNECT_STAYS(card.kind).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {refusal ? <Notice tone="failure">{refusal}</Notice> : null}
      </div>
    </Dialog>
  );
}

/**
 * The Gmail card's in-place address ask: the dialog the Connect
 * Gmail button opens. The field and the submit carry setup step 1's exact
 * words — "Support address", then "Connect Gmail" — so connecting from
 * here is the same flow as setup step 1, not a dead end pointing at it.
 * A refusal draws in the field the way the Stripe dialog draws its own;
 * a success redirects to Google's consent and closes the dialog.
 */
function GmailAddressDialog({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(connectGmailWithAddressAction, undefined);
  // A success returns the consent URL at the envelope's top level (W-56):
  // navigate to it whole-page — Google's consent in real mode, the local
  // callback in emulated mode. Without this the dialog just sat there on a
  // silent success (the dialog had the URL in state and never left).
  useEffect(() => {
    if (state?.ok && state.url) window.location.assign(state.url);
  }, [state]);
  return (
    <Dialog
      title={GMAIL_DIALOG_TITLE}
      alert={false}
      onClose={onClose}
      actions={
        <>
          <Button tone="quiet" onClick={onClose}>
            {CANCEL_LABEL}
          </Button>
          <button
            className={buttonClass()}
            type="submit"
            form="ob-gmail-connect"
            disabled={pending}
          >
            {GMAIL_DIALOG_TITLE}
          </button>
        </>
      }
    >
      <div className="ob-connector-dialog-body">
        <form id="ob-gmail-connect" action={formAction}>
          <Field
            label={GMAIL_ADDRESS_LABEL}
            id="ob-gmail-address-input"
            state={state?.ok === false ? 'error' : 'default'}
            error={state?.ok === false ? state.error : undefined}
          >
            <input
              id="ob-gmail-address-input"
              className="pg-input"
              type="email"
              name="address"
              autoComplete="email"
              placeholder="support@example.com"
            />
          </Field>
          <p className="ob-connector-note">{GMAIL_ADDRESS_HINT}</p>
        </form>
      </div>
    </Dialog>
  );
}

/** W-54: the Stripe permission dialog, Paste a key first. */
function StripeDialog({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(connectStripeAction, undefined);
  return (
    <Dialog
      title={STRIPE_DIALOG_TITLE}
      alert
      actions={
        <>
          <Button tone="quiet" onClick={onClose}>
            {CANCEL_LABEL}
          </Button>
          <button
            className={buttonClass()}
            type="submit"
            form="ob-stripe-connect"
            disabled={pending}
          >
            {STRIPE_DIALOG_TITLE}
          </button>
        </>
      }
    >
      <div className="ob-connector-dialog-body">
        <p className="ob-connector-section">{STRIPE_WILL_ASK_TITLE}</p>
        <ul>
          {STRIPE_WILL_ASK.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="ob-connector-section">{STRIPE_WILL_NEVER_TITLE}</p>
        <ul>
          {STRIPE_WILL_NEVER.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <ol className="ob-connector-steps">
          {STRIPE_STEPS.map((step, index) => (
            <li key={step}>{`${index + 1}. ${step}`}</li>
          ))}
        </ol>
        <form id="ob-stripe-connect" action={formAction}>
          <Field
            label={STRIPE_KEY_LABEL}
            id="ob-stripe-key-input"
            state={state?.ok === false ? 'error' : 'default'}
            error={state?.ok === false ? state.error : undefined}
          >
            <input
              id="ob-stripe-key-input"
              className="pg-input"
              type="password"
              name="key"
              autoComplete="off"
              placeholder="rk_test_"
            />
          </Field>
          <p className="ob-connector-note">{STRIPE_KEY_HINT}</p>
        </form>
      </div>
    </Dialog>
  );
}

/** W-56: the GitHub permission dialog, then the install page.
 * The dialog also offers the existing-installation
 * path — for an org that already has the app installed, GitHub's install
 * page never returns, so the authorization trip is the way in. */
function GithubDialog({
  onClose,
  onContinue,
  onUseExisting,
}: {
  onClose: () => void;
  onContinue: () => void;
  onUseExisting: () => void;
}) {
  return (
    <Dialog
      title={GITHUB_DIALOG_TITLE}
      alert
      actions={
        <>
          <Button tone="quiet" onClick={onClose}>
            {CANCEL_LABEL}
          </Button>
          <Button onClick={onContinue}>{GITHUB_CONTINUE_LABEL}</Button>
        </>
      }
    >
      <div className="ob-connector-dialog-body">
        <p className="ob-connector-section">{GITHUB_WILL_ASK_TITLE}</p>
        <ul>
          {GITHUB_WILL_ASK.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="ob-connector-note">{GITHUB_EXISTING_NOTE}</p>
        <Button tone="secondary" onClick={onUseExisting}>
          {GITHUB_EXISTING_LABEL}
        </Button>
      </div>
    </Dialog>
  );
}

/** W-57: the chat widget's manage view: snippet, allowed sites, starter prompts. */
function WidgetManageBody({ card, appUrl }: { card: ConnectorCardVm; appUrl: string }) {
  // Q-4: the origin comes from the server's env, not window.location — the
  // browser may be viewing through a different port or a stale host, and the
  // snippet it hands out must point at the deployment that serves widget.js.
  const snippet = card.widgetKey ? buildWidgetSnippet(`${appUrl}/widget.js`, card.widgetKey) : '';
  const [copied, setCopied] = useState(false);

  return (
    <div className="ob-widget-manage">
      <p className="ob-connector-section">{WIDGET_SNIPPET_LABEL}</p>
      <p className="ob-connector-note">{WIDGET_SNIPPET_LEAD}</p>
      <pre className="ob-widget-snippet" data-testid="widget-snippet">
        {snippet}
      </pre>
      <div className="ob-widget-copy-row">
        <Button
          tone="secondary"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(snippet);
            setCopied(true);
          }}
        >
          {copied ? WIDGET_COPIED : WIDGET_COPY_SNIPPET}
        </Button>
        {copied ? <span role="status">{WIDGET_COPIED_NOTICE}</span> : null}
      </div>
      <p className="ob-connector-note">{WIDGET_SNIPPET_HINT}</p>

      <SitesForm card={card} />
      <PromptsForm card={card} />
    </div>
  );
}

function SitesForm({ card }: { card: ConnectorCardVm }) {
  const [state, formAction, pending] = useActionState(saveWidgetSitesAction, undefined);
  return (
    <form action={formAction} className="ob-widget-sites">
      <p className="ob-connector-section">{WIDGET_SITES_TITLE}</p>
      <p className="ob-connector-note">{WIDGET_SITES_LEAD}</p>
      <Field
        label={WIDGET_SITES_LABEL}
        id="ob-widget-sites-input"
        state={state?.ok === false ? 'error' : 'default'}
        error={state?.ok === false ? state.error : undefined}
      >
        <textarea
          id="ob-widget-sites-input"
          className="pg-input"
          name="sites"
          rows={3}
          defaultValue={card.widgetSites.join('\n')}
        />
      </Field>
      <button className={buttonClass('secondary', 'sm')} type="submit" disabled={pending}>
        {WIDGET_SITES_SAVE}
      </button>
      {state?.ok && state.notice ? <p role="status">{state.notice}</p> : null}
    </form>
  );
}

function PromptsForm({ card }: { card: ConnectorCardVm }) {
  const [state, formAction, pending] = useActionState(saveStarterPromptsAction, undefined);
  return (
    <form action={formAction} className="ob-widget-prompts">
      <p className="ob-connector-section">{WIDGET_PROMPTS_TITLE}</p>
      <p className="ob-connector-note">{WIDGET_PROMPTS_LEAD}</p>
      <Field
        label={WIDGET_PROMPTS_LABEL}
        id="ob-widget-prompts-input"
        state={state?.ok === false ? 'error' : 'default'}
        error={state?.ok === false ? state.error : undefined}
      >
        <textarea
          id="ob-widget-prompts-input"
          className="pg-input"
          name="prompts"
          rows={3}
          defaultValue={card.starterPrompts.join('\n')}
        />
      </Field>
      <button className={buttonClass('secondary', 'sm')} type="submit" disabled={pending}>
        {WIDGET_PROMPTS_SAVE}
      </button>
      {state?.ok && state.notice ? <p role="status">{state.notice}</p> : null}
    </form>
  );
}
