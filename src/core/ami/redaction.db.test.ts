/**
 * The adapter-level redaction proof (issue #333, decision 0010): against
 * migrated PGlite, the answer pipeline — the same function the intake edge
 * and the catch-up cron run — hands the gateway model redacted customer
 * text, not the raw words. A real gateway adapter with an offline fetch
 * captures the request body; a conversation whose subject and message body
 * carry a pasted key, a card number and a connection link must arrive at
 * the model as typed placeholders, and the workspace's 'full' choice must
 * send them as written instead.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { answerConversation } from './answer';
import { createGatewayAmiModel } from '@/integrations/ami/gateway';
import { conversation, customer, message, organization, pigeonhole } from '@/db/schema';
import {
  buildConversation,
  buildCustomer,
  buildMessage,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';

/** The secrets the fake customer pasted into their thread. */
const PASTED_KEY = 'sk-ant-api03-4f8a2b6c9d1e7f3a5b8c2d6e9f1a4b7c2d8e5f3a';
const PASTED_LINK = 'postgres://admin:hunter2@db.internal.example:5432/app';

function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe('the answer pipeline redacts before the adapter call (PGlite, issue #333)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let holeId: string;
  let conversationId: string;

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
    // The leash (W-9/W-10): Ami works only after setup released it. The
    // what-Ami-reads column defaults to redact (issue #333).
    const orgRows = await db
      .insert(organization)
      .values(
        buildOrganization({
          setupFinishedAt: new Date('2026-12-01T09:00:00Z'),
        }),
      )
      .returning();
    orgId = must(orgRows[0], 'organization').id;

    const holeRows = await db
      .insert(pigeonhole)
      .values(
        buildPigeonhole({
          organizationId: orgId,
          sortOrder: 0,
          autonomy: 'ask_first',
        }),
      )
      .returning();
    holeId = must(holeRows[0], 'pigeonhole').id;

    // The customer pasted secrets into both the subject and the body.
    const customerRows = await db
      .insert(customer)
      .values(buildCustomer({ organizationId: orgId }))
      .returning();
    const customerId = must(customerRows[0], 'customer').id;

    const conversationRows = await db
      .insert(conversation)
      .values(
        buildConversation({
          organizationId: orgId,
          pigeonholeId: holeId,
          customerId,
          subject: `key ${PASTED_KEY} does not work`,
          status: 'needs_you',
        }),
      )
      .returning();
    conversationId = must(conversationRows[0], 'conversation').id;

    await db.insert(message).values(
      buildMessage({
        organizationId: orgId,
        conversationId,
        body: `our db is ${PASTED_LINK} and my card is 4111 1111 1111 1111`,
      }),
    );
  });

  /** One pipeline run against a gateway adapter whose requests are captured. */
  async function runPipeline(
    reading?: 'redact' | 'full',
  ): Promise<Array<Array<{ role: string; content: string }>>> {
    if (reading) {
      await db.update(organization).set({ amiReading: reading }).where(eq(organization.id, orgId));
    }
    const requests: Array<{ role: string; content: string }[]> = [];
    const ami = createGatewayAmiModel(
      {
        apiKey: 'test-key',
        model: 'test-model',
        pigeonholes: [{ id: holeId, name: 'How-to', description: 'questions' }],
        readingMode: reading,
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as {
            messages: { role: string; content: string }[];
          };
          requests.push(body.messages);
          // The sort and the draft want different answer shapes; the
          // sort's system prompt opens with the triage line.
          const isSort = String(body.messages[0]?.content).startsWith('You triage customer email');
          const content = isSort
            ? `{"pigeonholeId": ${JSON.stringify(holeId)}, "confidence": 92}`
            : '{"text": "A person will follow up on the redacted details."}';
          return new Response(
            JSON.stringify({
              choices: [{ message: { content } }],
            }),
            { status: 200 },
          );
        },
      },
      'development',
    );
    const result = await answerConversation(db, ami, {
      organizationId: orgId,
      conversationId,
    });
    expect(result).toMatchObject({ ok: true });
    return requests;
  }

  it('the sort request carries placeholders, not the pasted secrets', async () => {
    const requests = await runPipeline();
    // One sort and one draft crossed the fake gateway.
    expect(requests.length).toBeGreaterThanOrEqual(2);
    const sortUser = must(
      requests[0]?.find((m: { role: string }) => m.role === 'user'),
      'sort user message',
    ).content as string;
    expect(sortUser).toContain('[API key removed]');
    expect(sortUser).toContain('[Connection link removed]');
    expect(sortUser).toContain('[Card number removed]');
    expect(sortUser).not.toContain(PASTED_KEY);
    expect(sortUser).not.toContain(PASTED_LINK);
    expect(sortUser).not.toContain('4111');
  });

  it('the draft request redacts the thread and the open question too', async () => {
    const requests = await runPipeline();
    const draftUser = must(
      requests[1]?.find((m: { role: string }) => m.role === 'user'),
      'draft user message',
    ).content as string;
    expect(draftUser).toContain('[API key removed]');
    expect(draftUser).not.toContain(PASTED_KEY);
    expect(draftUser).not.toContain(PASTED_LINK);
    // The stored draft is the model's own words, untouched by redaction:
    // catch-up and drafts behave as before on redacted content.
    expect(draftUser).toContain('[Card number removed]');
  });

  it("the workspace's 'full' choice sends the thread as written", async () => {
    const requests = await runPipeline('full');
    const sortUser = must(
      requests[0]?.find((m: { role: string }) => m.role === 'user'),
      'sort user message',
    ).content as string;
    expect(sortUser).toContain(PASTED_KEY);
    expect(sortUser).toContain(PASTED_LINK);
    expect(sortUser).toContain('4111 1111 1111 1111');
  });
});
