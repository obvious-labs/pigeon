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
  // Core: the domain. No framework, no driver, no layers above it.
  {
    files: ['src/core/**'],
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
          ),
        },
      ],
    },
  },
  // db: imports nothing from the other layers.
  {
    files: ['src/db/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: restricted(
            'next',
            'react',
            'react-dom',
            '@/app/*',
            '@/features/*',
            '@/core/*',
            '@/ui/*',
            '@/integrations/*',
            '@/workflows/*',
          ),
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
