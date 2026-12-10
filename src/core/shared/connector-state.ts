/**
 * The one honest connector-state rule (item 4, the owner's live report of
 * Dec 10: "the connectors page doesn't show gmail is connected" while the
 * sync worked). The Connectors page card, the page's connected count and
 * the sidebar's count must all read a connected row through THIS predicate,
 * so no two renderers can disagree about what "Connected" means.
 *
 * The sync's own predicate (listGmailSyncWorkspaces) selects connected
 * Gmail rows WITH an access token, and syncGmailWorkspace throws on a
 * connected row without one — a card saying Connected over a row the sync
 * can never use is the lie that report describes. Layer-neutral on purpose
 * (AGENTS.md): core/connectors' view and data-access/setup's count both
 * import it from here.
 */

/** The row fields the honest-state rule reads. Never a credential itself. */
export interface ConnectorStateRow {
  kind: string;
  state: string;
  /** Whether the row holds the access token its consumers need. Undefined
   * for callers that predate the field (the rule then cannot demote). */
  hasAccessToken?: boolean;
  /** The connect/sync stamp: present on rows a real consent wrote. */
  lastSyncedAt?: Date | null;
}

export type HonestConnectorState = 'connected' | 'needs_attention' | 'refused' | 'not_connected';

/**
 * The state a connected row may honestly claim. In a deployed environment
 * a connected Gmail row that lost its credential — no token, but the
 * lastSyncedAt a real consent writes — is Needs attention, not Connected:
 * the sync's selection rejects it and the per-workspace cycle throws on
 * it. The demo reseed's tokenless display row (no lastSyncedAt) and
 * emulated CI rows (tokenless by design) stay Connected — sync never
 * selects them, so calling them Needs attention would be its own lie.
 */
export function honestConnectorState(
  row: ConnectorStateRow,
  deployed: boolean,
): HonestConnectorState {
  if (row.state === 'connected') {
    if (
      deployed &&
      row.kind === 'gmail' &&
      row.hasAccessToken === false &&
      row.lastSyncedAt !== null &&
      row.lastSyncedAt !== undefined
    ) {
      return 'needs_attention';
    }
    // GH-1 (todo_OYwI6hF9): a connected GitHub row without the stored
    // installation id cannot serve a read in a deployed environment —
    // githubConnectorForWorkspace returns null for exactly this row shape,
    // so the card and the gateway read one condition, never two. The
    // seeded demo row and any checker residue claiming Connected over
    // nothing render as Not connected here; emulated contexts (CI,
    // sandbox, the demo reseed) keep the demo draw Connected.
    if (deployed && row.kind === 'github' && row.hasAccessToken === false) {
      return 'not_connected';
    }
    return 'connected';
  }
  if (row.state === 'needs_attention') return 'needs_attention';
  if (row.state === 'refused') return 'refused';
  return 'not_connected';
}

/**
 * The deployed check the state rule needs, as a layer-neutral pure function:
 * UI and core files cannot import the integrations mode resolver (the
 * boundary rule), so the flag's source lives beside the rule it feeds.
 * True for preview and production — the environments where a connected
 * row must be backed by a real credential.
 */
export function isDeployedAppEnv(appEnv: string): boolean {
  return appEnv === 'preview' || appEnv === 'production';
}
