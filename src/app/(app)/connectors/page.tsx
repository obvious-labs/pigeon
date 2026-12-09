import { ConnectorActions } from './connector-buttons';
import './connectors.css';
import { Card } from '../../../../design/system/components/Card';
import { Chip } from '../../../../design/system/components/Chip';
import { requireAuthSession } from '@/auth/session';
import { resolveWorkspaceId } from '@/core/workspace';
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
  NEST_ITEMS,
  NEST_TITLE,
  NEST_VOTE_LABEL,
  NOT_CONNECTED_ASK,
  SLACK_DECLINED_COPY,
  needsAttentionLine,
} from '@/core/connectors/copy';
import { loadConnectorsPageData } from '@/core/connectors/page';
import { buildConnectorsView } from '@/core/connectors/view';
import { getDb } from '@/db';
import { getEnv } from '@/env';

/** The copy for the callback routes' one-word result flags. */
const CONNECT_FLAGS: Record<string, string> = {
  'slack-failed': 'Slack could not be connected just now. Try again from its card.',
  'github-failed': 'GitHub could not be connected just now. Try again from its card.',
};

/**
 * The Connectors page (track 7, W-50..W-59): the connect prototype's
 * /connectors screen. Three groups of cards, two coming-soon cards, and
 * the "Still in the nest" vote list. Every read is scoped to the session
 * person's workspace via resolveWorkspaceId.
 */
export default async function ConnectorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const data = await loadConnectorsPageData(db, organizationId);
  const view = buildConnectorsView(data);
  const { connect } = await searchParams;
  const flag = typeof connect === 'string' ? CONNECT_FLAGS[connect] : undefined;
  // Q-4: the widget snippet's origin must be the deployment the widget is
  // actually served from (server-derived), never the browser's location —
  // a stale tab or proxy port could otherwise write a wrong src into the
  // copied snippet.
  const appUrl = getEnv().appUrl;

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

      {flag ? (
        <p className="connectors-notice" role="status">
          {flag}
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
                    {card.state === 'connected' ? (
                      <Chip tone="green">Connected</Chip>
                    ) : card.state === 'needs_attention' ? (
                      <Chip tone="orange">Needs attention</Chip>
                    ) : null}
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
                  <ConnectorActions card={card} appUrl={appUrl} />
                </Card>
              </div>
            ))}
            {group.cards.some((card) => card.kind === 'notion') ? comingSoonCards('context') : null}
            {group.cards.some((card) => card.kind === 'github') ? comingSoonCards('issues') : null}
          </div>
        </section>
      ))}

      <section className="connectors-nest">
        <h2 className="connectors-group-title">{NEST_TITLE}</h2>
        <p className="connectors-group-blurb">{NEST_BLURB}</p>
        <div className="connectors-nest-list">
          {NEST_ITEMS.map((item) => (
            <div key={item.name} className="connector-nest-card">
              <Card>
                <div className="connector-card-top">
                  <h3 className="connector-tile-name">{item.name}</h3>
                  <Chip tone="neutral">{`${item.votes} votes`}</Chip>
                </div>
                <p className="connector-card-description">{item.description}</p>
                <button className="pg-btn pg-btn--secondary pg-btn--sm" type="button">
                  {NEST_VOTE_LABEL}
                </button>
              </Card>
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
        <svg
          aria-hidden="true"
          viewBox="0 0 40 40"
          width="28"
          height="28"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="18" cy="20" r="14" fill="var(--ground)" />
          <path d="M30 16 L39 20 L30 24 Z" fill="var(--ground)" />
          <circle cx="21" cy="17" r="4.5" fill="var(--orange)" />
          <circle cx="21" cy="17" r="2" fill="var(--ink)" />
        </svg>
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
