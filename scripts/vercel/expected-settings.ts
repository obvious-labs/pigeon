/**
 * Settings no vercel.json manifest can hold, declared here and checked by
 * `pnpm vercel:doctor` against the live project (names only, never values).
 * A PR that needs a new setting adds it to this list.
 */
export interface ExpectedSettings {
  /** Environment variable names that must exist, per Vercel environment. */
  envVars: Array<{
    name: string;
    targets: Array<'production' | 'preview' | 'development'>;
    sensitive?: boolean;
  }>;
  /** Git deployment settings no manifest can hold (decision 0001: every PR gets a preview). */
  git: {
    createDeployments: 'enabled';
    disableRepositoryDispatchEvents: false;
    /** A non-null ignore command would skip some branches' builds. */
    commandForIgnoringBuildStep: null;
  };
  /** Settings the doctor reports as manual when they cannot be read by API. */
  manual: string[];
}

export const expectedSettings: ExpectedSettings = {
  envVars: [
    // Injected per environment by the Neon Marketplace integration; the
    // doctor verifies the integration is connected rather than the value.
    { name: 'DATABASE_URL', targets: ['production', 'preview'] },
    // AES-256-GCM key ring for stored connector credentials (decision 0028);
    // stored as a sensitive env var for production and preview.
    { name: 'CREDENTIAL_ENCRYPTION_KEYS', targets: ['production', 'preview'], sensitive: true },
    // The bearer secret Vercel cron sends to the /api/cron routes and a
    // checker sends to run a job on demand (decision 0007).
    { name: 'CRON_SECRET', targets: ['production', 'preview'] },
    // Slack OAuth credentials for the real connect flow on deployed envs; the refusal gate fails honestly when unset.
    { name: 'SLACK_CLIENT_ID', targets: ['production', 'preview'] },
    { name: 'SLACK_CLIENT_SECRET', targets: ['production', 'preview'] },
    // Notion OAuth credentials for the live read-only adapter (W-55, decision 0018); all three targets so previews and local dev connect for real too.
    { name: 'NOTION_OAUTH_CLIENT_ID', targets: ['production', 'preview', 'development'] },
    { name: 'NOTION_OAUTH_CLIENT_SECRET', targets: ['production', 'preview', 'development'] },
    // The open-source launch flip: the GitHub repository is
    // public, so production renders the repo links (header, footer, docs,
    // the deploy button's gate, part 2). Set once on the live project; the
    // doctor verifies it stays.
    { name: 'NEXT_PUBLIC_REPO_IS_PUBLIC', targets: ['production'] },
  ],
  git: {
    createDeployments: 'enabled',
    disableRepositoryDispatchEvents: false,
    commandForIgnoringBuildStep: null,
  },
  manual: [
    'Neon Marketplace integration connected with preview branching (no public API; verify in dashboard)',
  ],
};
