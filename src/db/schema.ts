/**
 * The Pigeon v1 domain schema. Every table the 125 criteria and the
 * prototypes name; nothing beyond them (build rule: nothing beyond the 125).
 *
 * Files:
 * - auth.ts — Better Auth tables, workspaces (organizations), members, invitations
 * - inbox.ts — customers, pigeonholes, conversations, messages, Ami's drafts,
 *   facts, decisions, handoffs, loop-ins and the activity log
 * - flocks.ts — flocks, members, issue links, return flight, hunches, house rules
 * - connectors.ts — the six connectors, chat widget sites, feedback notes
 * - billing.ts — subscription state, the card on file, invoices, webhook events
 * - security.ts — the workspace security event log (issue #331)
 */
export * from './schema/auth';
export * from './schema/inbox';
export * from './schema/flocks';
export * from './schema/connectors';
export * from './schema/billing';
export * from './schema/security';
