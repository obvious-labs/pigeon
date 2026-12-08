/**
 * Vercel configuration as code (docs/decisions/0001, 0009).
 *
 * A Vercel project reads its manifest from vercel.json, not vercel.ts, so
 * `pnpm vercel:sync` renders this module to the committed vercel.json and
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
}

export const vercelConfig: VercelConfig = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  // Deploy parity (0001): migrations run by the deploy, before next build.
  // DATABASE_URL is present in the build environment on Vercel; the app
  // build itself needs no secrets (src/env.ts validates lazily).
  buildCommand: 'pnpm db:migrate && pnpm build',
  installCommand: 'pnpm install --frozen-lockfile',
  framework: 'nextjs',
  functions: {
    'src/app/**/route.ts': { maxDuration: 60 },
    'src/app/**/page.tsx': { maxDuration: 60 },
  },
};

export default vercelConfig;
