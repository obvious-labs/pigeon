/**
 * OD4-03: the paired writes commit all-or-nothing. A test-only deferred
 * constraint trigger aborts the transaction at commit time (after every
 * write has succeeded), which is the honest way to prove the boundary:
 * if any write ran outside the transaction, its row would survive the
 * abort. Test setup only — no migration (decision 0010).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { moveConversation, listActivity } from '@/data-access/inbox';
import { saveWidgetSites } from '@/core/connectors/connect';
import { sendComposerReply } from '@/core/ami/send';
import {
  buildActivityLogEntry,
  buildConversation,
  buildCustomer,
  buildOrganization,
  buildPigeonhole,
  buildUser,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import {
  activityLog,
  amiDraft,
  chatWidgetSite,
  connector,
  conversation,
  customer,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';

const PROBE_DDL = (table: string, probeName: string) => `
  CREATE TABLE ${probeName}_armed (armed boolean NOT NULL DEFAULT false);
  INSERT INTO ${probeName}_armed (armed) VALUES (false);
  CREATE FUNCTION ${probeName}_abort() RETURNS trigger AS $$
  BEGIN
    IF (SELECT armed FROM ${probeName}_armed) THEN
      RAISE EXCEPTION 'rollback probe armed (test)';
    END IF;
    RETURN NULL;
  END;
  $$ LANGUAGE plpgsql;
  CREATE CONSTRAINT TRIGGER ${probeName}_trigger
    AFTER INSERT ON ${table}
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION ${probeName}_abort();
`;

describe('paired writes are transactional (OD4-03)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let otherHoleId: string;
  let userId: string;
  let customerId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values(buildUser()).returning();
    userId = users[0]!.id;
    const orgs = await db
      .insert(organization)
      .values(buildOrganization({ setupFinishedAt: new Date() }))
      .returning();
    orgId = orgs[0]!.id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, sortOrder: 0 }),
        buildPigeonhole({ organizationId: orgId, name: 'How-to', nameKey: 'how-to', sortOrder: 1 }),
      ])
      .returning();
    holeId = holes[0]!.id;
    otherHoleId = holes[1]!.id;
    const customers = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    customerId = customers[0]!.id;
  });

  it('move: an abort at commit rolls the pigeonhole update back with the log line', async () => {
    const convos = await db
      .insert(conversation)
      .values(buildConversation({ organizationId: orgId, pigeonholeId: holeId, customerId }))
      .returning();
    const conversationId = convos[0]!.id;

    await client.exec(PROBE_DDL('activity_log', 'probe_activity'));
    await client.exec('UPDATE probe_activity_armed SET armed = true');

    await expect(
      moveConversation(db, {
        organizationId: orgId,
        conversationId,
        pigeonholeId: otherHoleId,
        movedById: userId,
      }),
    ).rejects.toThrow(/rollback probe armed/);

    const [row] = await db.select().from(conversation).where(eq(conversation.id, conversationId));
    expect(row!.pigeonholeId).toBe(holeId);
    expect(await listActivity(db, orgId, conversationId)).toHaveLength(0);
  });

  it('widget sites: an abort at commit rolls the delete back with the reinserts', async () => {
    const connectors = await db
      .insert(connector)
      .values({
        id: crypto.randomUUID(),
        organizationId: orgId,
        kind: 'chat_widget',
        state: 'connected',
        widgetKey: 'wk-test',
      })
      .returning();
    const connectorId = connectors[0]!.id;
    await db.insert(chatWidgetSite).values({
      id: crypto.randomUUID(),
      connectorId,
      organizationId: orgId,
      origin: 'old.example.com',
    });

    await client.exec(PROBE_DDL('chat_widget_site', 'probe_site'));
    await client.exec('UPDATE probe_site_armed SET armed = true');

    await expect(
      saveWidgetSites(db, { organizationId: orgId, text: 'app.example.com' }),
    ).rejects.toThrow(/rollback probe armed/);

    const sites = await db
      .select()
      .from(chatWidgetSite)
      .where(eq(chatWidgetSite.connectorId, connectorId));
    expect(sites).toHaveLength(1);
    expect(sites[0]!.origin).toBe('old.example.com');
  });

  it('composer reply: an abort at commit leaves no draft, approval or log line', async () => {
    const convos = await db
      .insert(conversation)
      .values(buildConversation({ organizationId: orgId, pigeonholeId: holeId, customerId }))
      .returning();
    const conversationId = convos[0]!.id;

    await client.exec(PROBE_DDL('activity_log', 'probe_composer'));
    await client.exec('UPDATE probe_composer_armed SET armed = true');

    await expect(
      sendComposerReply(db, {
        organizationId: orgId,
        conversationId,
        body: 'On it — refunding the duplicate now.',
        senderId: userId,
      }),
    ).rejects.toThrow(/rollback probe armed/);

    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, conversationId));
    expect(drafts).toHaveLength(0);
    const log = await db.select().from(activityLog).where(eq(activityLog.organizationId, orgId));
    expect(log).toHaveLength(0);
  });

  it('the positive paths still commit: move, sites and composer reply land together', async () => {
    const convos = await db
      .insert(conversation)
      .values(buildConversation({ organizationId: orgId, pigeonholeId: holeId, customerId }))
      .returning();
    const conversationId = convos[0]!.id;

    const moved = await moveConversation(db, {
      organizationId: orgId,
      conversationId,
      pigeonholeId: otherHoleId,
      movedById: userId,
    });
    expect(moved!.pigeonholeId).toBe(otherHoleId);
    const log = await listActivity(db, orgId, conversationId);
    expect(log).toHaveLength(1);
    expect(log[0]!.action).toBe('moved');

    const connectors = await db
      .insert(connector)
      .values({
        id: crypto.randomUUID(),
        organizationId: orgId,
        kind: 'chat_widget',
        state: 'connected',
        widgetKey: 'wk-test-2',
      })
      .returning();
    const saved = await saveWidgetSites(db, {
      organizationId: orgId,
      text: 'app.example.com',
    });
    expect(saved.ok).toBe(true);
    const sites = await db
      .select()
      .from(chatWidgetSite)
      .where(eq(chatWidgetSite.connectorId, connectors[0]!.id));
    expect(sites).toHaveLength(1);
    expect(sites[0]!.origin).toBe('app.example.com');

    const reply = await sendComposerReply(db, {
      organizationId: orgId,
      conversationId,
      body: 'On it — refunding the duplicate now.',
      senderId: userId,
    });
    expect(reply!.draftId).toBeTruthy();
    const drafts = await db
      .select()
      .from(amiDraft)
      .where(eq(amiDraft.conversationId, conversationId));
    expect(drafts).toHaveLength(1);
    expect(drafts[0]!.status).toBe('pending_send');
    expect(drafts[0]!.approvedById).toBe(userId);
  });

  // Sanity: buildActivityLogEntry stays referenced for the factories import
  // contract; the log seeding itself is covered by the positive-path test.
  it('the activity factory builds a valid append-only entry', () => {
    const entry = buildActivityLogEntry({ organizationId: orgId, conversationId: null });
    expect(entry.action).toBe('sorted');
  });
});
