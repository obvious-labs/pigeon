import tseslint from 'typescript-eslint';

/**
 * Layer boundaries (see AGENTS.md "Where things go" and docs/decisions/0001).
 * These rules are the only walls between the layers, so they are deliberate
 * and proven by src/testing/boundaries.test.ts.
 *
 * Zones and their forbidden imports:
 * - app/features/workflows (edges): no driver, no drizzle, no db schema
 *   (only core imports tables), no integrations (core calls providers).
 * - core (domain): no framework imports, no driver; it receives a database
 *   handle as an argument and imports tables from @/db/schema.
 * - db: no imports from any other layer; opens no connection at import time.
 * - integrations: no app/ui/features; speaks to providers, not the database.
 * - ui: no core (except @/core/shared pure helpers), db, auth or integrations; components take data as props.
 * - design/system: the design system, outside src/. Presentational only: react and
 *   its own modules; it imports no app code, no database, no providers. src imports
 *   it only through the @design/* alias (never a deep relative path).
 * - Every file under src/ except src/env.ts is forbidden to read process.env.
 */
const restricted = (...names: string[]) =>
  names.map((group) => ({
    group: [group],
    message: 'Boundary rule: see AGENTS.md "Where things go".',
  }));

const edgeRestrictions = restricted(
  'drizzle-orm',
  'drizzle-orm/*',
  'postgres',
  '@/db/schema*',
  '@/db/index',
  '@/integrations/*',
);

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'next-env.d.ts',
      'drizzle/**',
      'test/fixtures/**',
      '.claude/**',
      '.agents/**',
      // Design-system extraction working area: the skill's own script
      // (ds.mjs) must not be hand-patched to satisfy lint, and gen.mjs /
      // patterns.json are extraction state, not app code.
      'ds-work/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Edges: app, features, workflows.
  {
    files: ['src/app/**', 'src/features/**', 'src/workflows/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: edgeRestrictions }] },
  },
  // API route handlers are the one edge that opens the database handle
  // themselves (AGENTS.md "An edge" shows getDb() at the route): no session
  // exists to thread a handle through, and cron has none at all. They
  // still import no driver and no db schema, and never the integrations.
  {
    files: ['src/app/api/**/route.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: restricted(
            'drizzle-orm',
            'drizzle-orm/*',
            'postgres',
            '@/db/schema*',
            '@/integrations/*',
          ),
        },
      ],
    },
  },
  // Core: the domain. No framework, no driver, no layers above it. The
  // emulated-adapter ban does not reach core's test files: db tests build
  // the doubles themselves — runtime code goes through the integrations'
  // dispatch.
  {
    files: ['src/core/**'],
    ignores: ['src/core/**/*.test.ts', 'src/core/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: restricted(
            'next',
            'next/*',
            'react',
            'react-dom',
            'postgres',
            '@/app/*',
            '@/features/*',
            '@/ui/*',
            '@/workflows/*',
            '@/db/index',
            '@/db/migrate',
            // The emulated adapters live behind the integrations' dispatch:
            // core never imports src/emulated directly.
            '@/emulated/*',
          ),
        },
      ],
    },
  },
  // db: imports nothing from the other layers. The one carve-out:
  // @/core/shared holds layer-neutral pure modules (no db, no providers,
  // no state) — the columns' value domains live there (see the ui zone
  // for the same pattern). Gitignore-style negation inside one group is
  // what carves it out — extglobs silently match nothing.
  {
    files: ['src/db/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...restricted(
              'next',
              'react',
              'react-dom',
              '@/app/*',
              '@/features/*',
              '@/ui/*',
              '@/integrations/*',
              '@/workflows/*',
            ),
            {
              group: ['@/core/*', '!@/core/shared', '!@/core/shared/**'],
              message:
                'db imports nothing from core; the only exception is the layer-neutral pure modules in @/core/shared. See AGENTS.md "Where things go".',
            },
          ],
        },
      ],
    },
  },
  // integrations: provider adapters. Framework-free; persistence goes through core.
  {
    files: ['src/integrations/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: restricted(
            'next',
            'next/*',
            'react',
            'react-dom',
            'postgres',
            '@/app/*',
            '@/features/*',
            '@/ui/*',
            '@/db/*',
          ),
        },
      ],
    },
  },
  // ui: presentational only. The one carve-out: @/core/shared holds
  // layer-neutral pure helpers (no db, no providers, no state), which
  // presentational code may format with. Gitignore-style negation inside
  // one group is what carves it out — extglobs silently match nothing.
  {
    files: ['src/ui/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...restricted('@/db/*', '@/auth/*', '@/integrations/*', '@/features/*'),
            {
              group: ['@/core/*', '!@/core/shared', '!@/core/shared/**'],
              message:
                'ui takes data as props; the only core exception is the pure helpers in @/core/shared. See AGENTS.md "Where things go".',
            },
          ],
        },
      ],
    },
  },
  // design/system: the design system, outside src/. Presentational only —
  // react and its own modules; it imports no app code, no database, no
  // providers, and nothing from src at all. Components take data as props.
  {
    files: ['design/system/**'],
    // Storybook stories are dev tooling, not shipped components — they import
    // storybook internals, which no shipped module may do.
    ignores: ['design/system/stories/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: restricted(
            'next',
            'next/*',
            'react-dom',
            '@/app/*',
            '@/features/*',
            '@/workflows/*',
            '@/core/*',
            '@/data-access/*',
            '@/db/*',
            '@/auth/*',
            '@/emails/*',
            '@/emulated/*',
            '@/integrations/*',
            '@/testing/*',
            '@/ui/*',
          ),
        },
      ],
    },
  },
  // Only src/env.ts reads process.env.
  {
    files: ['src/**'],
    ignores: ['src/env.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'process', property: 'env', message: 'Only src/env.ts reads process.env.' },
      ],
    },
  },
);
