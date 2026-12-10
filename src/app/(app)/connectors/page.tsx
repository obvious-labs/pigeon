import type { Metadata } from 'next';

import { ConnectorActions } from './connector-buttons';
import { castConnectorVoteAction } from './cast-vote-action';
import './connectors.css';
import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { Notice } from '@design/components/Notice';
import { PigeonMark } from '@design/components/Brand';
import { requireWorkspaceContext } from '@/auth/workspace';
import type { ConnectorKind } from '@/core/connectors/copy';
import {
  CARD_DESCRIPTION,
  COMING_SOON_CARDS,
  COMING_SOON_LABEL,
  COMING_SOON_NOTE,
  CONNECTED_COUNT,
  CONNECTORS_BLURB,
  CONNECTORS_TITLE,
  NEST_BLURB,
  NEST_TITLE,
  NEST_VOTE_LABEL,
  NEST_VOTED_LABEL,
  NOT_CONNECTED_ASK,
  GOOGLE_UNVERIFIED_WARNING,
  GOOGLE_UNVERIFIED_EXPECTED,
  GOOGLE_UNVERIFIED_CLICK,
  GOOGLE_UNVERIFIED_SAFE,
  GOOGLE_UNVERIFIED_PRIVACY_LABEL,
  GOOGLE_UNVERIFIED_PRIVACY_HREF,
  SLACK_DECLINED_COPY,
  needsAttentionLine,
  slackConnectFlagWords,
  githubConnectFlagWords,
} from '@/core/connectors/copy';
import { loadConnectorsPageData } from '@/core/connectors/page';
import { buildConnectorsView, showGoogleUnverifiedAlert, stateChip } from '@/core/connectors/view';
import { connectIncompleteWords } from '@/core/shared/error-words';
import type { ConnectorCardState } from '@/core/connectors/copy';
import { getEnv } from '@/env';
import { isDeployedAppEnv } from '@/core/shared/connector-state';

export const metadata: Metadata = { title: 'Connectors' };

/** The card's state chip (W-58) — every card names its state, never an empty slot. */
function CardStateChip({ state }: { state: ConnectorCardState }) {
  const chip = stateChip(state);
  return <Chip tone={chip.tone}>{chip.label}</Chip>;
}

/** The copy for the callback routes' one-word result flags. */
const CONNECT_FLAGS: Record<string, string> = {
  'slack-failed': connectIncompleteWords('Slack'),
  'slack-connected': 'Slack is connected.',
  'github-failed': connectIncompleteWords('GitHub'),
  'github-connected': 'GitHub is connected.',
  'notion-failed': connectIncompleteWords('Notion'),
  // todo_Z9fgFlHU: the Gmail callback returns Connectors-page trips here —
  // the success flag completes the same pattern the Slack callback uses.
  'gmail-connected': 'Gmail is connected.',
};

/** The failure sentence a Gmail consent refusal returns with. The callback
 * only ever writes its own designed sentences into this param, but the query
 * is still untrusted input: capped and rendered as text, never markup
 * (todo_Z9fgFlHU — a refusal must be readable on the page it belongs to). */
const CONSENT_ERROR_MAX_LENGTH = 300;

function consentErrorWords(raw: string | string[] | undefined): string | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined;
  return raw.slice(0, CONSENT_ERROR_MAX_LENGTH);
}

/**
 * The Connectors page (track 7, W-50..W-59): the connect prototype's
 * /connectors screen. Three groups of cards, two coming-soon cards, and
 * the "Still in the nest" vote list. Every read is scoped to the session
 * person's workspace via requireWorkspaceContext.
 */
export default async function ConnectorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const data = await loadConnectorsPageData(db, organizationId, userId);
  // Item 4: the honest-state rule is mode-aware — in a deployed environment
  // a connected Gmail card must be backed by the token the sync selects on.
  const view = buildConnectorsView(data, new Date(), isDeployedAppEnv(getEnv().appEnv));
  const { connect, reason, error } = await searchParams;
  const flag = typeof connect === 'string' ? CONNECT_FLAGS[connect] : undefined;
  const consentError = consentErrorWords(error);
  // The Slack callback names its failing step (the GitHub flow's reason-code
  // pattern); its banner says the step's designed words, not a generic
  // sentence — the Dec 10 production bounce must never land silent again.
  const flagWords =
    connect === 'slack-failed' && flag
      ? slackConnectFlagWords(typeof reason === 'string' ? reason : undefined)
      : connect === 'github-failed' && flag
        ? githubConnectFlagWords(typeof reason === 'string' ? reason : undefined)
        : flag;
  // Q-4: the widget snippet's origin must be the deployment the widget is
  // actually served from (server-derived), never the browser's location —
  // a stale tab or proxy port could otherwise write a wrong src into the
  // copied snippet.
  const appUrl = getEnv().appUrl;
  // The Gmail card's unverified-app preparation (todo_CeWSYDVo): rendered
  // while Google's verification is pending on the hosted deployment only
  // (DB-5's SITE_WIDGET_KEY lever; a fork's own client never sees the
  // warning). Flipping GOOGLE_OAUTH_VERIFIED to 1 hides it.
  const unverifiedGoogleAlert = showGoogleUnverifiedAlert(getEnv());

  return (
    <div className="connectors-page">
      <header className="connectors-head">
        <div>
          <h1 className="connectors-title">{CONNECTORS_TITLE}</h1>
          <p className="connectors-blurb">{CONNECTORS_BLURB}</p>
        </div>
        {/* The prototype's count treatment: a display-font figure with the
            word "connected" set small and quiet beside it. */}
        <span className="connectors-count">
          {`${view.countConnected} of ${view.countTotal}`}
          <span className="connectors-count-word">{CONNECTED_COUNT}</span>
        </span>
      </header>

      {flagWords ? (
        <p className="connectors-notice" role="status">
          {flagWords}
        </p>
      ) : null}
      {consentError ? (
        <p className="connectors-notice" role="alert">
          {consentError}
        </p>
      ) : null}
      {view.notice ? (
        <p className="connectors-notice" role="status">
          {view.notice}
        </p>
      ) : null}

      {view.groups.map((group) => (
        <section key={group.title} className="connectors-group">
          <div className="connectors-group-head">
            <h2 className="connectors-group-title">{group.title}</h2>
            <p className="connectors-group-blurb">{group.blurb}</p>
          </div>
          <div className="connectors-cards">
            {group.cards.map((card) => (
              <div key={card.kind} className="connector-card">
                <Card>
                  <div className="connector-card-top">
                    <div className="connector-tile">
                      <ConnectorMark kind={card.kind} />
                      <h3 className="connector-tile-name">{card.name}</h3>
                    </div>
                    <CardStateChip state={card.state} />
                  </div>
                  <p className="connector-card-description">{CARD_DESCRIPTION[card.kind]}</p>
                  {/* W-59: the prototype draws the Needs-attention words in the
                      card's scope-line slot, above the button. */}
                  {card.scopeLine ? (
                    <p className="connector-card-scope">{card.scopeLine}</p>
                  ) : card.state === 'needs_attention' ? (
                    <p className="connector-card-scope">{needsAttentionLine(card.kind)}</p>
                  ) : null}
                  {card.state === 'not_connected' || card.state === 'refused' ? (
                    <p className="connector-card-ask">
                      {card.state === 'refused' && card.kind === 'slack'
                        ? SLACK_DECLINED_COPY
                        : NOT_CONNECTED_ASK[card.kind]}
                    </p>
                  ) : null}
                  {card.kind === 'gmail' && card.state !== 'connected' && unverifiedGoogleAlert ? (
                    <Notice>
                      {GOOGLE_UNVERIFIED_WARNING} {GOOGLE_UNVERIFIED_EXPECTED}{' '}
                      {GOOGLE_UNVERIFIED_CLICK} {GOOGLE_UNVERIFIED_SAFE}{' '}
                      <a href={GOOGLE_UNVERIFIED_PRIVACY_HREF}>{GOOGLE_UNVERIFIED_PRIVACY_LABEL}</a>
                    </Notice>
                  ) : null}
                  <ConnectorActions card={card} appUrl={appUrl} />
                </Card>
              </div>
            ))}
            {group.cards.some((card) => card.kind === 'notion') ? comingSoonCards('context') : null}
            {group.cards.some((card) => card.kind === 'github') ? comingSoonCards('issues') : null}
          </div>
        </section>
      ))}

      {/* The prototype draws the whole nest as one wash card (connect.html
          .cn-nest): head, then a four-item grid of name/vote rows. CK-3:
          every count is the connector_vote rows, and the button casts the
          signed-in person's one vote — a spent vote shows as spent. */}
      <section className="connectors-nest pg-card pg-card--wash">
        <div className="connectors-nest-head">
          <h2 className="connectors-group-title">{NEST_TITLE}</h2>
          <p className="connectors-nest-sub">{NEST_BLURB}</p>
        </div>
        <div className="connectors-nest-grid">
          {view.nest.map((item) => (
            <div key={item.key} className="connectors-nest-item">
              <div className="connectors-nest-item-head">
                <span className="connectors-nest-name">{item.name}</span>
                <span className="connectors-nest-votes">
                  {`${item.votes} ${item.votes === 1 ? 'vote' : 'votes'}`}
                </span>
              </div>
              <p className="connectors-nest-why">{item.description}</p>
              {item.votedByMe ? (
                <button aria-pressed className="pg-btn pg-btn--secondary" disabled type="button">
                  {NEST_VOTED_LABEL}
                </button>
              ) : (
                <form
                  action={async () => {
                    'use server';
                    const result = await castConnectorVoteAction(item.key);
                    // The form edge discards the envelope, so a refusal is
                    // surfaced in the log rather than swallowed.
                    if (!result.ok) console.warn('connector vote refused:', result.error);
                  }}
                >
                  <button aria-pressed={false} className="pg-btn pg-btn--secondary" type="submit">
                    {NEST_VOTE_LABEL}
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** The coming-soon cards of one group, with their artwork and scope line. */
function comingSoonCards(group: 'context' | 'issues') {
  return COMING_SOON_CARDS.filter((card) => card.group === group).map((card) => (
    <div key={card.name} className="connector-card connector-card--coming">
      <Card>
        <div className="connector-card-top">
          <div className="connector-tile">
            <ConnectorMark kind={card.name.toLowerCase() as 'sentry' | 'linear'} />
            <h3 className="connector-tile-name">{card.name}</h3>
          </div>
          <Chip tone="neutral">{COMING_SOON_LABEL}</Chip>
        </div>
        <p className="connector-card-description">{card.description}</p>
        <p className="connector-card-scope">{COMING_SOON_NOTE}</p>
      </Card>
    </div>
  ));
}

/**
 * The connector's brand mark, as the prototype draws it: real artwork for
 * the five providers (the same files the site uses) and the pigeon mark on
 * its own ink chip for the chat widget.
 */
function ConnectorMark({ kind }: { kind: ConnectorKind | 'sentry' | 'linear' }) {
  if (kind === 'chat_widget') {
    return (
      <span className="connector-icon connector-icon--own">
        <PigeonMark onInk />
      </span>
    );
  }
  return (
    <img
      alt=""
      className="connector-icon"
      height="44"
      src={`/site/connector-${kind}.jpg`}
      width="44"
    />
  );
}
