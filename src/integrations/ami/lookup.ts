/**
 * The real connector-lookup adapter (W-22, todo_JIh9oJ6x): the fact-gathering
 * half of the Ami answer pipeline in real modes. Same shape as the emulated
 * double's lookup — one provider query in, facts out — but the facts come
 * from the workspace's connected tools through the providers' read-only
 * endpoints. Every leg is a query: the billing snapshot is read, issues are
 * searched; nothing here can write anywhere.
 *
 * Notion is queried like the other legs (the owner's Dec 10 reversal of
 * decision 0025's skip): a connected workspace's synced pages are searched
 * and each title match is a fact with its page URL. A not-connected
 * provider has no credential, which is "no fact", never a fault: the leg
 * answers an empty list silently (2026-12-10 — production logged three
 * stack-traced AdapterNotImplementedError warnings per answer because the
 * gateway model refused lookups for every provider). A connected provider
 * whose call fails throws like any other adapter fault, so the answer path
 * reports it instead of swallowing it.
 *
 * fetch is injected so tests run offline (CI depends on nothing outside
 * the repo).
 */
import type { LookupRequest } from './types';
import { searchInstallationIssues } from '../github/api';
import { searchNotionPages } from '../notion/real';
import { createStripeRealConnector } from '../stripe/real';
import type { CustomerBillingSnapshot } from '../stripe/types';

export type ConnectorLookup = (
  request: LookupRequest,
) => Promise<{ provider: LookupRequest['provider']; summary: string; sourceUrl?: string }[]>;

export interface ConnectorLookupOptions {
  /**
   * The workspace's Stripe restricted test key, when the connection stored
   * one (the paste flow persists it on the connector row). The billing
   * facts come from the real adapter's snapshot on this key (SR-2).
   */
  stripeKey?: string;
  /** The GitHub App installation credentials, when the workspace connected one. */
  github?: { installationId: string; appId: string; privateKey: string };
  /**
   * The workspace's Notion OAuth token, when the connection stored one
   * (the connect callback writes it). The Notion leg (the owner's Dec 10
   * reversal of decision 0025's skip) searches the synced pages with it.
   */
  notionToken?: string;
  /** Injectable transport; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

/** The words of the query, lower-cased, for matching provider results. */
function queryTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter((token) => token.length > 2);
}

/**
 * Read-only GitHub issue search across the installation's repositories —
 * issues only, never pull requests, and nothing is ever written (W-56).
 */
export async function githubIssueFacts(options: {
  installationId: string;
  appId: string;
  privateKey: string;
  query: string;
  fetchImpl?: typeof fetch;
}): Promise<string[]> {
  const hits = await searchInstallationIssues(
    {
      installationId: options.installationId,
      appId: options.appId,
      privateKey: options.privateKey,
      fetchImpl: options.fetchImpl,
    },
    options.query,
  );
  return hits
    .slice(0, 3)
    .map((hit) => `issue ${hit.repo}#${hit.number}, ${hit.state} — ${hit.title}`);
}

/**
 * Read-only Notion page search (the owner's Dec 10 reversal of decision
 * 0025's skip): the workspace's synced pages whose titles match the
 * customer's words, each returned as a fact with its page URL so the
 * evidence card can link to the source. Only the search endpoint is
 * called — a query, nothing written (W-55).
 */
export async function notionPageFacts(options: {
  token: string;
  query: string;
  fetchImpl?: typeof fetch;
}): Promise<Array<{ summary: string; sourceUrl?: string }>> {
  const pages = await searchNotionPages({
    accessToken: options.token,
    query: options.query,
    fetchImpl: options.fetchImpl,
  });
  const tokens = queryTokens(options.query);
  const matches = pages.filter((page) => {
    const title = page.title.toLowerCase();
    return tokens.some((token) => title.includes(token));
  });
  return matches.slice(0, 3).map((page) => ({
    summary: `page "${page.title}"`,
    ...(page.url ? { sourceUrl: page.url } : {}),
  }));
}

/**
 * The billing snapshot → the facts a draft grounds on (SR-2): the real
 * adapter's getCustomerSnapshot is the one source of customer billing
 * facts in a real mode — never the seed's scripted rows. Each settled
 * charge, subscription and invoice becomes one fact line.
 */
export function billingFactsFromSnapshot(snapshot: CustomerBillingSnapshot): string[] {
  const lines: string[] = [];
  for (const charge of snapshot.charges) {
    lines.push(
      `charge ${charge.id} for $${charge.amountUsd.toFixed(2)}, ${charge.status}` +
        (charge.description ? ` — ${charge.description}` : ''),
    );
  }
  for (const subscription of snapshot.subscriptions) {
    lines.push(`subscription ${subscription.id}, ${subscription.status} — ${subscription.planName}`);
  }
  for (const invoice of snapshot.invoices) {
    lines.push(
      `invoice ${invoice.number} for $${invoice.totalUsd.toFixed(2)}, ${invoice.status}`,
    );
  }
  return lines;
}

/**
 * The real lookup the workspace's connected credentials produce. Each leg
 * stands alone: a provider without a stored credential answers no facts,
 * and one provider's fault never blocks the others (the answer pipeline
 * asks each provider separately and reports faults per provider).
 */
export function createConnectorLookup(options: ConnectorLookupOptions): ConnectorLookup {
  return async (request: LookupRequest) => {
    switch (request.provider) {
      case 'stripe': {
        // No stored key is a not-connected workspace: no facts, silently —
        // the same answer the emulated double's demo path gives, so the
        // demo path is untouched (SR-8).
        if (!options.stripeKey) return [];
        // SR-2: the facts come from the real adapter's snapshot on the
        // workspace's stored key — charges, subscriptions and invoices in
        // one read — never from a bare charge list or seeded rows. The
        // adapter is built per call with the key as its only state, so no
        // credential is cached between lookups (D-4: on demand).
        const stripe = createStripeRealConnector({
          accountKey: options.stripeKey,
          fetchImpl: options.fetchImpl,
        });
        const snapshot = await stripe.getCustomerSnapshot(request.query);
        // An unknown customer id is no facts, not a fault — the same
        // silent answer a not-connected workspace gives.
        if (!snapshot) return [];
        return billingFactsFromSnapshot(snapshot).map((summary) => ({
          provider: request.provider,
          summary,
        }));
      }
      case 'github': {
        if (!options.github) return [];
        const summaries = await githubIssueFacts({
          installationId: options.github.installationId,
          appId: options.github.appId,
          privateKey: options.github.privateKey,
          query: request.query,
          fetchImpl: options.fetchImpl,
        });
        return summaries.map((summary) => ({ provider: request.provider, summary }));
      }
      case 'notion': {
        // The owner's Dec 10 reversal of decision 0025's skip: a connected
        // Notion workspace's synced pages are queried and each match is a
        // fact with its page URL. Never fake it with the emulated double's
        // pages; a not-connected workspace answers no facts, silently.
        if (!options.notionToken) return [];
        const matches = await notionPageFacts({
          token: options.notionToken,
          query: request.query,
          fetchImpl: options.fetchImpl,
        });
        return matches.map((match) => ({
          provider: request.provider,
          summary: match.summary,
          ...(match.sourceUrl ? { sourceUrl: match.sourceUrl } : {}),
        }));
      }
      default: {
        // The LookupProvider domain is the three cases above; an unknown
        // provider is a type error today and a silent skip never a crash.
        return [];
      }
    }
  };
}
