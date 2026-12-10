/**
 * Connectors (track 7): the six connectors and their state, plus the chat
 * widget's allowed sites (W-57). Provider SDKs live in src/integrations/;
 * this table only records the connection, exactly as its card says it
 * (W-50, W-51).
 * state: connected | not_connected | needs_attention (W-58, W-59)
 */
import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { ConnectorKind, FeedbackNoteStatus } from '@/core/shared/enums';
import { organization, user } from './auth';

/** gmail | slack | chat_widget | stripe | notion | github (W-50). */
export const connector = pgTable(
  'connector',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ConnectorKind>().notNull(),
    state: text('state').notNull().default('not_connected'),
    /** What Pigeon may do there, as the card words it: "read, send" (W-51). */
    scopes: text('scopes'),
    /** The connected identity: the Gmail address, the Slack workspace, the Stripe test account. */
    externalAccount: text('external_account'),
    /**
     * Gmail only: the consent token the connector's own adapter calls need
     * (list the support address's mail, send its replies). The widget,
     * Stripe, Notion and GitHub adapters take none, so the column stays null
     * there. Rotation and revocation are track 7's job.
     */
    accessToken: text('access_token'),
    /**
     * Gmail only: Google's long-lived credential, minted because the consent
     * asks offline access. The access token dies in about an hour; without
     * this column the connection silently stops working the same day
     * (2026-12-09). Rotation and revocation are track 7's job.
     */
    refreshToken: text('refresh_token'),
    /**
     * Gmail only: when the stored access token stops working. Google mints
     * them for about an hour (2026-12-09); the connector refreshes through
     * the refresh token before this moment instead of failing same-day.
     * Null on legacy rows — unknown, treated as still usable until a call
     * says otherwise.
     */
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    /**
     * Gmail only: the history cursor the sync poll resumes from (OD-5 D2).
     * Gmail's history API replays every change after this id, so the cursor
     * — not the process — is the sync's memory: a redeploy between poll
     * cycles loses nothing. Null until the first sync cycle initializes it.
     */
    gmailHistoryId: text('gmail_history_id'),
    /**
     * Gmail only: when the chosen past-mail window's one-time backfill last
     * ran (OD-5 P2). Null on two workspaces with different meanings: a new
     * connection whose save has not backfilled yet, and a workspace whose
     * choice was consumed before the backfill code deployed (C2's race —
     * setup finished, cursor initialized, window never imported). The sync
     * cycle treats the null marker + stored window choice + finished setup
     * combination as the second case and runs the backfill once, then
     * stamps this column so no later cycle re-runs it.
     */
    gmailBackfillRanAt: timestamp('gmail_backfill_ran_at', { withTimezone: true }),
    /** Chat widget only: the snippet key (C-10). */
    widgetKey: text('widget_key'),
    /** Chat widget only: the words the chat offers before anyone writes (W-57). */
    starterPrompts: text('starter_prompts').array(),
    /** Who connected it, for the card's "Connected … by …." line (W-51). */
    connectedById: text('connected_by_id').references(() => user.id, { onDelete: 'set null' }),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('connector_org_kind_unique').on(table.organizationId, table.kind)],
);

/** A site allowed to show the chat (W-57, C-10). */
export const chatWidgetSite = pgTable(
  'chat_widget_site',
  {
    id: text('id').primaryKey(),
    connectorId: text('connector_id')
      .notNull()
      .references(() => connector.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    origin: text('origin').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('chat_widget_site_unique').on(table.connectorId, table.origin)],
);

/**
 * A shared customer Slack channel (C-11, W-53): the channel id is how an
 * inbound Slack event finds its workspace. The id is unique across all
 * workspaces — a channel belongs to exactly one, so routing is a lookup,
 * never a guess. `company` is the customer side of the shared channel
 * ("Shared between Fieldnote Studio and Bird Seed"), used when intake
 * creates a customer for a first-time author.
 */
export const slackChannel = pgTable(
  'slack_channel',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    connectorId: text('connector_id')
      .notNull()
      .references(() => connector.id, { onDelete: 'cascade' }),
    channelId: text('channel_id').notNull(),
    name: text('name').notNull(),
    company: text('company'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('slack_channel_channel_id_unique').on(table.channelId),
    index('slack_channel_org_idx').on(table.organizationId),
  ],
);

/**
 * Feedback notes (track 10, W-81, W-82): the team's notes to the people who
 * make Pigeon. Status is changed only by them.
 */
export const feedbackNote = pgTable(
  'feedback_note',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => user.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    /** received | planned | fixed (W-81) */
    status: text('status').$type<FeedbackNoteStatus>().notNull().default('received'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Maker delivery (change order, woc_feedbackDeliv1): the note is saved
     * first, then delivered after the response as one GitHub issue and one
     * Slack post. `deliveryAttemptedAt` is the guard: the delivery step sets
     * it once, atomically, so a re-invocation can never create a duplicate
     * issue. The other columns hold what the attempt produced.
     */
    deliveryAttemptedAt: timestamp('delivery_attempted_at', { withTimezone: true }),
    deliveryIssueUrl: text('delivery_issue_url'),
    deliverySlackAt: timestamp('delivery_slack_at', { withTimezone: true }),
    deliveryLastError: text('delivery_last_error'),
  },
  (table) => [index('feedback_note_org_idx').on(table.organizationId, table.createdAt)],
);

/**
 * Connector votes (CK-3): one "I want this" vote per signed-in person per
 * nest connector — the numbers the Connectors page's "Still in the nest"
 * section and the changelog's "Next up" line display. Votes are a product
 * demand signal, deliberately not organization-scoped: every count the
 * screen shows is this table's rows, nothing else.
 */
export const connectorVote = pgTable(
  'connector_vote',
  {
    id: text('id').primaryKey(),
    /** The nest connector's stable key (NEST_KEYS in core/connectors/copy). */
    connectorKey: text('connector_key').notNull(),
    personId: text('person_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('connector_vote_person_key_unique').on(table.personId, table.connectorKey),
    index('connector_vote_key_idx').on(table.connectorKey),
  ],
);
