/**
 * Vercel configuration as code (docs/decisions/0001, 0009).
 *
 * This module lives at scripts/vercel/config.ts — not at the repo root —
 * because Vercel now parses a root vercel.ts as a native config file, which
 * collides with the committed vercel.json manifest ("Multiple configuration
 * files found"). `pnpm vercel:sync` renders this module to vercel.json and
 * `pnpm vercel:doctor` checks both the manifest and the live project for
 * drift. Nothing that vercel.json can express may be set in the dashboard;
 * what no manifest can hold (env vars, the Neon integration, deployment
 * protection) is declared in scripts/vercel/expected-settings.ts.
 */

export interface VercelConfig {
  $schema: string;
  buildCommand: string;
  installCommand: string;
  framework: string;
  functions: Record<string, { maxDuration: number }>;
  /** Edge redirects, e.g. the www→apex canonicalization (S-6, decision 0021). */
  redirects: Array<{
    source: string;
    destination: string;
    /** 308 (default) or 302. */
    statusCode?: number;
  }>;
  /** The cron schedules (decision 0007), evaluated in UTC. */
  crons: Array<{ path: string; schedule: string }>;
}

export const vercelConfig: VercelConfig = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  // Deploy parity (0001): migrations run by the deploy, before next build.
  // DATABASE_URL is present in the build environment on Vercel; the app
  // build itself needs no secrets (src/env.ts validates lazily).
  buildCommand: 'pnpm db:migrate && pnpm build',
  installCommand: 'pnpm install --frozen-lockfile',
  framework: 'nextjs',
  // One canonical origin (S-6, decision 0021): every www visit moves to the
  // apex at the edge, so the OAuth state cookie and callback always share a
  // single host and PRODUCTION_ORIGINS can trust the apex alone.
  redirects: [
    {
      source: 'www\\.trypigeon\\.app/:path*',
      destination: 'https://trypigeon.app/:path*',
    },
  ],
  functions: {
    'src/app/**/route.ts': { maxDuration: 60 },
    'src/app/**/page.tsx': { maxDuration: 60 },
  },
  // The billing schedules (decision 0007), all UTC: the conversation
  // count resets on the 1st (W-67), the trial reminder and the retry
  // expiry check daily at distinct hours (W-71, W-74). The flock
  // landing check (K-9) runs every five minutes so a merged pull
  // request lands its flock within minutes. Each path is a
  // route that checks CRON_SECRET and calls one core function, so a
  // checker can run the same job on demand off the clock.
  crons: [
    { path: '/api/cron/billing-monthly-reset', schedule: '0 0 1 * *' },
    { path: '/api/cron/billing-trial-reminders', schedule: '0 12 * * *' },
    { path: '/api/cron/billing-retry-expiry', schedule: '0 6 * * *' },
    { path: '/api/cron/flock-landings', schedule: '*/5 * * * *' },
    // The pending-send dispatch (W-24): every minute, so an approved reply
    // waits at most one tick past its 10-second undo window.
    { path: '/api/cron/ami-dispatch', schedule: '* * * * *' },
    // The model-down catch-up (W-33): every minute, so conversations that
    // arrived while the model was down are sorted (and drafted per
    // autonomy) within a minute of the model coming back — no person
    // needs to touch them first.
    { path: '/api/cron/ami-catch-up', schedule: '* * * * *' },
    // The Gmail history-sync poll (OD-5, D3): every minute, so mail
    // delivered to a connected Gmail support address lands within about
    // 60 seconds (C1). The poll is also the safety net that recovers a
    // missed webhook delivery from the stored cursor.
    { path: '/api/cron/gmail-sync', schedule: '* * * * *' },
  ],
};
