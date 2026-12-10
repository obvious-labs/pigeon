/**
 * The Bird Seed demo workspace builder (Q-6).
 *
 * Recipe for a stranger:
 *   pnpm db:seed   — creates the demo workspace in an empty database
 *   pnpm db:reset  — wipes every table and seeds it again, in seconds
 *
 * What it creates: one workspace, "Bird Seed" (support@birdseed.example),
 * with its five team members, the eight built-in pigeonholes, the six
 * connected connectors, its own Flock subscription, three in-the-air and two
 * landed flocks, Ami's hunch, three house rules, and 129 conversations (61
 * open in the seven inbox pigeonholes, Malin snoozed, 3 done, 64 shooed,
 * plus the answered members of the flocks and a little customer history).
 * Every drawn person, count and amount from the prototypes is exact: Inbox
 * 61, Flocks 3, Ami 6 drafts, Connectors 6 of 6, Bug 12, Billing 7, How-to
 * 23, Feature request 9, Urgent 2, Needs a human 3, Kind words 5, Shooed 64,
 * the $58.00 refund draft, and the $145.00 monthly invoices.
 *
 * The seed writes through the typed tables of src/db/schema (the same tables
 * the data-access layer reads) and pins no environment: it takes a database
 * handle, so tests run it on PGlite and the CLI runs it on Postgres. It is
 * itself a checker mechanism (decision 0010): runnable on demand, outside
 * production.
 *
 * The builder's sections live in their own domain modules (split per the
 * audit's oversized-modules table): helpers and the shared context, the
 * conversation domains, the flock members, and the flock, billing and
 * activity write-outs. This file is the orchestrator: the workspace and
 * team prelude, the domain calls in the original order, and the summary.
 */
import { member, organization, user } from '@/db/schema/auth';
import { chatWidgetSite, connector, slackChannel } from '@/db/schema/connectors';
import { houseRule } from '@/db/schema/flocks';
import { pigeonhole } from '@/db/schema/inbox';
import type { AnyDb } from '@/data-access/types';
import {
  CHAT_WIDGET_SITES,
  connectorsForSeed,
  FLOCKS,
  FEEDBACK_NOTES,
  HOUSE_RULES,
  PIGEONHOLES,
  SHARED_SLACK_CHANNELS,
  TEAM,
} from './data';
import { onDay, truncateAll, ORGANIZATION_ID, type SeedSummary } from './helpers';
import { createSeedContext } from './context';
import {
  seedDrawnConversations,
  seedShooed,
  seedHowToFill,
  seedApprovedDone,
  seedHandedDone,
  seedHistory,
  writeOutInboxRows,
} from './seed-conversations';
import { seedFlockMembers } from './seed-flock-members';
import { writeOutFlocks } from './seed-flocks';
import { writeOutBilling } from './seed-billing';
import { writeOutActivity, writeOutFeedbackNotes } from './seed-activity';

export { rowsOf } from './helpers';
export type { SeedSummary } from './helpers';

/**
 * Fill an empty database with the demo workspace. With an empty database it
 * is idempotent by construction; to redo it, truncate first (resetWorkspace).
 *
 * `deployedConnectors` is the mode-aware switch (GH-1, todo_OYwI6hF9):
 * false (the default, every test and emulated run) writes the full demo
 * draw with GitHub connected to birdseed/app; true — for a seed or reseed
 * deliberately run against a deployed database, where the gateway calls
 * real GitHub — writes the GitHub row honestly as not_connected. A caller
 * unsure which side it is on should pass
 * isDeployedAppEnv(getEnv().appEnv) (core/shared/connector-state).
 */
export async function seedWorkspace(
  db: AnyDb,
  opts?: { deployedConnectors?: boolean },
): Promise<SeedSummary> {
  const ctx = createSeedContext();
  const connectors = connectorsForSeed(opts?.deployedConnectors ?? false);

  // Workspace and team (W-5: a workspace named after the company).
  await db.insert(organization).values({
    id: ORGANIZATION_ID,
    name: 'Bird Seed',
    slug: 'bird-seed',
    supportAddress: 'support@birdseed.example',
    // Setup finished: the demo workspace is past "Release Ami" (W-10).
    setupFinishedAt: onDay('2026-11-20', 9, 0),
  });
  await db.insert(user).values(
    TEAM.map((t) => ({
      id: `usr-${t.key}`,
      name: t.name,
      email: `${t.name.toLowerCase().replace(/[^a-z]+/g, '.')}@birdseed.example`,
      emailVerified: true,
    })),
  );
  await db.insert(member).values(
    TEAM.map((t) => ({
      id: `mem-${t.key}`,
      organizationId: ORGANIZATION_ID,
      userId: `usr-${t.key}`,
      role: t.role,
      jobTitle: t.title,
    })),
  );

  // Pigeonholes (W-8), in sidebar order.
  await db.insert(pigeonhole).values(
    PIGEONHOLES.map((h, i) => ({
      id: `ph-${h.key}`,
      organizationId: ORGANIZATION_ID,
      name: h.name,
      // Hyphenated, like every reader of the built-ins (the visitor
      // handoff's 'needs-a-human', Ami settings' 'how-to') and like
      // ensureWorkspaceForUser's creation path (builtinPigeonholeNameKey,
      // which this layer may not import — db imports nothing from core).
      nameKey: h.key.replace(/_/g, '-'),
      description: h.description,
      ownerId: h.owner ? `usr-${h.owner}` : null,
      autonomy: h.autonomy,
      color: h.color,
      sortOrder: i,
      isBuiltIn: true,
    })),
  );

  // Connectors (W-50), plus the widget's allowed sites. Mode-aware (GH-1):
  // in a deployed environment the GitHub row is written not_connected —
  // see connectorsForSeed. The prototype's manage dialog draws the
  // provenance line: "Connected Sep 14, 9:05 AM by Wren."
  await db.insert(connector).values(
    connectors.map((c) => ({
      id: `cnx-${c.kind}`,
      organizationId: ORGANIZATION_ID,
      kind: c.kind,
      state: c.state,
      scopes: c.scopes,
      externalAccount: c.externalAccount,
      widgetKey: c.kind === 'chat_widget' ? 'wk-demo-birdseed' : null,
      lastSyncedAt: c.kind === 'notion' ? onDay('2026-12-08', 10, 40) : null,
      connectedById: 'usr-wren',
      createdAt: onDay('2026-09-14', 9, 5),
    })),
  );
  await db.insert(chatWidgetSite).values(
    CHAT_WIDGET_SITES.map((origin, i) => ({
      id: `cws-${i}`,
      connectorId: 'cnx-chat_widget',
      organizationId: ORGANIZATION_ID,
      origin,
    })),
  );
  await db.insert(slackChannel).values(
    SHARED_SLACK_CHANNELS.map((channel) => ({
      id: channel.id,
      organizationId: ORGANIZATION_ID,
      connectorId: 'cnx-slack',
      channelId: channel.channelId,
      name: channel.name,
      company: channel.company,
    })),
  );

  // House rules (W-44).
  await db.insert(houseRule).values(
    HOUSE_RULES.map((text, i) => ({
      id: `rule-${i}`,
      organizationId: ORGANIZATION_ID,
      text,
      createdById: 'usr-wren',
      createdAt: onDay('2026-12-01', 9, 0),
    })),
  );

  // The conversation domains, in the builder's original order.
  seedDrawnConversations(ctx);
  seedFlockMembers(ctx);
  seedShooed(ctx);
  seedHowToFill(ctx);
  seedApprovedDone(ctx);
  seedHandedDone(ctx);
  seedHistory(ctx);

  // The write-outs, in the builder's original order.
  await writeOutInboxRows(db, ctx);
  await writeOutFlocks(db, ctx);
  await writeOutBilling(db);
  await writeOutActivity(db, ctx);
  await writeOutFeedbackNotes(db);

  return {
    organization: 'Bird Seed',
    users: TEAM.length,
    pigeonholes: PIGEONHOLES.length,
    customers: ctx.customers.size,
    conversations: ctx.conversationRows.length,
    messages: ctx.messageRows.length,
    drafts: ctx.draftRows.length,
    flocks: FLOCKS.length,
    flockMembers: ctx.flockMemberRows.length,
    connectors: connectors.length,
    activityEntries: ctx.activityRows.length,
    feedbackNotes: FEEDBACK_NOTES.length,
  };
}

/** A reset in one call: wipe everything, seed again. Under 20 seconds. */
export async function resetWorkspace(
  db: AnyDb,
  opts?: { deployedConnectors?: boolean },
): Promise<SeedSummary> {
  await truncateAll(db);
  return seedWorkspace(db, opts);
}
