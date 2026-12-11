/**
 * Identity and workspaces, shaped for Better Auth (decision 0003).
 * Workspaces are Better Auth organizations; the pigeon-specific columns on
 * `organization` are the extras W-5, W-10, W-43 and W-49 need.
 * Field names follow Better Auth's required model shape; columns are snake_case.
 */
import { sql } from 'drizzle-orm';
import { type InvitationStatus } from '@/core/shared/enums';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    /** Armed only after the enrollment code verifies (issue #330). */
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex('user_email_unique').on(table.email)],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex('session_token_unique').on(table.token)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index('account_user_idx').on(table.userId)],
);

/** Single-use emailed sign-in links, valid 15 minutes (W-2). */
export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/**
 * The workspace. Extra columns beyond Better Auth's organization model:
 * - supportAddress: the connected support address (W-7, W-51). Written only
 *   in completeGmailConsent, after Google proved the granted account matches
 *   the typed address (audit finding 4). One address, one workspace: the
 *   lower-cased unique index is what inbound routing's LIMIT 1 leans on.
 * - setupFinishedAt: set when "Release Ami" finishes setup (W-9, W-10)
 * - amiPausedAt: set while "Pause Ami" is on (W-43)
 */
export const organization = pgTable(
  'organization',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    logo: text('logo'),
    metadata: text('metadata'),
    supportAddress: text('support_address'),
    /**
     * Setup progress (W-6): the step the wizard shows, 1..4, plus the past-mail
     * choice step 1 recorded (see setupPastMailChoices). Progress lives on the
     * workspace so a reload, a new tab or Replay setup resumes exactly here.
     */
    setupStep: integer('setup_step').notNull().default(1),
    setupPastMailChoices: text('setup_past_mail_choices'),
    setupFinishedAt: timestamp('setup_finished_at', { withTimezone: true }),
    amiPausedAt: timestamp('ami_paused_at', { withTimezone: true }),
    /**
     * What Ami may read in this workspace (issue #333): 'redact' (the
     * default) replaces common secret shapes with typed placeholders
     * before every model request; 'full' sends customer text as written.
     * The gateway applies it; the Ami screen's settings card writes it.
     */
    amiReading: text('ami_reading').notNull().default('redact'),
    /**
     * The retention window (issue #332): completed conversations older
     * than this many days are deleted by the daily cron's sweep. Null
     * means the window is off, the default: nothing is ever deleted on
     * a clock until an owner sets a number here.
     */
    retentionDays: integer('retention_days'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('organization_slug_unique').on(table.slug),
    // Audit finding 4: inbound mail routes by this column with LIMIT 1, so
    // two workspaces must never hold the same address (case-insensitively).
    // Expression index — it also catches writers that skip the lower-casing
    // the consent flow does. NULLs are exempt (multiple workspaces without
    // an address is the normal pre-consent state).
    uniqueIndex('organization_support_address_lower_unique').on(
      sql`lower(${table.supportAddress})`,
    ),
  ],
);

/** The only role distinction in v1 is ownership (decision 0003, W-76). */
export const member = pgTable(
  'member',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    jobTitle: text('job_title'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('member_org_idx').on(table.organizationId, table.userId)],
);

/** Team invitations (W-61, W-79): one email, one link, past its expiry unusable. */
export const invitation = pgTable(
  'invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role'),
    status: text('status').$type<InvitationStatus>().notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    inviterId: text('inviter_id').references(() => user.id, { onDelete: 'set null' }),
    // When the invite went out — the invitations card's "Sent just now" /
    // "sent today" (W-61). Added expand-first with a default (AGENTS.md).
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('invitation_org_idx').on(table.organizationId, table.status)],
);

/**
 * The workspace's sign-in policy (issue #330): one row per workspace whose
 * owner requires a particular sign-in method. Absent row means any method
 * works; a 'google' row makes the magic-link doors refuse for every
 * member. The row is written only through the owner-gated action.
 *
 * Deliberately its own table rather than an organization column: the
 * migration-repair tests (0026/0027/0030) build their incident databases
 * from a truncated journal and seed organization rows with the current
 * code's schema, so any later organization column breaks them. Policy has
 * its own table and stays out of their way.
 */
export const signInPolicy = pgTable(
  'sign_in_policy',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    method: text('method').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex('sign_in_policy_org_unique').on(table.organizationId)],
);

/**
 * The two-factor plugin's per-person record (issue #330). The model name is
 * the export key Better Auth's drizzle adapter resolves, so it must stay
 * `twoFactor`. The secret and backup codes are encrypted at rest by the
 * plugin; `verified` is false between "enable" and the confirming code, and
 * the failure counters back the plugin's attempt budget and account lockout.
 */
export const twoFactor = pgTable(
  'two_factor',
  {
    id: text('id').primaryKey(),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    verified: boolean('verified').notNull().default(true),
    failedVerificationCount: integer('failed_verification_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
  },
  (table) => [index('two_factor_user_idx').on(table.userId)],
);
