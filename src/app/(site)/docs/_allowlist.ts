/**
 * The public docs allowlist, in one place: a docs page renders on the
 * marketing site only if its docs/-relative path is listed here. Build notes,
 * decision records, and bug or audit reports stay internal by not being
 * listed; adding a new public doc means adding one line here.
 *
 * TODO(1.4) doc moves touch this file only.
 */
export const DOCS_SITE_ALLOWLIST: readonly string[] = [
  'README.md',
  'getting-started.md',
  'architecture.md',
  'self-hosting.md',
  'guides/adding-a-connector.md',
  'reporting-a-bug.md',
  'build-lessons.md',
] as const;

/** GitHub path prefix for every "Edit on GitHub" link on a docs page. */
export const DOCS_GITHUB_EDIT_BASE = 'https://github.com/obvious-labs/pigeon/blob/main/';
