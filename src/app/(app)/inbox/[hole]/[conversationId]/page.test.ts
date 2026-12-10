import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression (PR #61, the conversation-detail 500): the page eagerly built
 * the live connectors in the render path, and in production mode the
 * unimplemented Stripe adapter threw AdapterNotImplementedError before the
 * page could render or fall back to notFound. The page must render with
 * the production-mode adapter set — an unimplemented connector degrades
 * the connector-derived evidence gracefully (decision 0008).
 */

const flush = vi.hoisted(() => ({
  calls: [] as Array<[unknown, { stripe?: unknown; gmail?: unknown; slack?: unknown }, unknown]>,
}));

vi.mock('@/env', () => ({
  getEnv: () => ({
    appEnv: 'production',
    appUrl: 'https://www.trypigeon.app',
    envId: 'production',
    databaseUrl: 'postgres://db.example.com:5432/pigeon',
    allowTestSignIn: false,
  }),
}));

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

vi.mock('@/auth/session', () => ({
  requireAuthSession: async () => ({ user: { id: 'user-1', name: 'Wren Tomblin' } }),
}));

vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'member' },
  }),
}));

// W-39: the page reads the workspace's stored connector credentials; there are
// none in this test (no connection), so the Gmail and Slack connectors stay absent.
vi.mock('@/data-access/connector-credentials', () => ({
  getConnectorCredentials: async () => undefined,
}));

vi.mock('@/data-access/team', () => ({
  listMembersWithUsers: async () => [],
}));

vi.mock('@/core/ami/send', () => ({
  flushDueDraftForConversation: async (...args: (typeof flush.calls)[number]) => {
    flush.calls.push(args);
  },
  // The page awaits the budgeted flush; the underlying flush is the mocked
  // one above. FLUSH_RENDER_BUDGET_MS is re-exported for the assertion.
  flushDueDraftForConversationWithinBudget: async (...args: (typeof flush.calls)[number]) => {
    flush.calls.push(args);
  },
  FLUSH_RENDER_BUDGET_MS: 5_000,
}));

vi.mock('@/core/conversations/detail', () => ({
  getConversationDetail: async () => ({
    id: 'conv-1',
    subject: 'A question about Bird Seed',
    status: 'open',
    sortConfidence: 95,
    snoozedUntil: null,
    holdingReplySentAt: null,
    assignedTo: null,
    customer: { name: 'Kaya Kimura', email: 'kaya@example.com' },
    pigeonhole: { id: 'hole-1', name: 'Billing', nameKey: 'billing', autonomy: 'ask_first' },
    facts: [],
  }),
}));

vi.mock('@/core/conversations/queue', () => ({
  getInboxSidebar: async () => ({ pigeonholes: [] }),
  listInboxRows: async () => [],
  listPigeonholeRows: async () => [],
}));

vi.mock('@/features/inbox/view', () => ({
  customerFactRows: () => [],
  customerSpokeLast: () => false,
  toConnectedView: () => [],
  toEarlierView: () => [],
  assigneeChipOf: (name: string | null) => (name ? `Assigned to ${name.split(' ')[0]}` : null),
  firstNameOf: (name: string) => name.split(' ')[0] ?? name,
  toDraftCardView: () => null,
  toEvidenceView: () => [],
  toHandoffNoteView: () => null,
  toHumanReplyView: () => null,
  toLoopInView: () => [],
  toLowConfidenceView: () => null,
  toQueueRowView: () => ({}),
  toThreadMessageViews: () => [],
  toWhosOnItView: () => null,
}));

describe('ConversationPage under the production adapter set', () => {
  beforeEach(() => {
    flush.calls.length = 0;
  });

  it('renders with the production adapter set, degrading the unimplemented connectors', async () => {
    const page = (await import('./page')).default;
    const element = await page({
      params: Promise.resolve({ hole: 'all', conversationId: 'conv-1' }),
      // D-1 (Dec 9 sweep): the page reads the current filter from the URL so
      // the queue beside the thread is the list the person came from.
      searchParams: Promise.resolve({ filter: 'needs-you' }),
    });
    expect(element).toBeTruthy();

    // The flush ran against the production adapter set: the real Stripe
    // connector (#74), with Slack (unimplemented) and Gmail (no consent
    // token) present as absent — never as a throw into the render path.
    expect(flush.calls).toHaveLength(1);
    const call = flush.calls[0];
    expect(call).toBeDefined();
    // The page passes the per-organization builder now: resolving it with
    // the mocked (connectionless) db yields the production set — the real
    // Stripe connector (#74), with Slack and Gmail absent for want of a
    // stored token (W-39, C-11) — never a throw into the render path.
    const connectors = await (
      call![1] as (
        db: unknown,
        orgId: string,
      ) => Promise<{
        stripe?: unknown;
        gmail?: unknown;
        slack?: unknown;
      }>
    )({}, 'org-1');
    expect(connectors.stripe).toBeDefined();
    expect(connectors.gmail).toBeUndefined();
    expect(connectors.slack).toBeUndefined();
  });
});
