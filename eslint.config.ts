import tseslint from 'typescript-eslint';

/**
 * Layer boundaries (see AGENTS.md "Where things go" and docs/decisions/0001).
 * These rules are the only walls between the layers, so they are deliberate
 * and proven by src/testing/boundaries.test.ts.
 *
 * Zones and their forbidden imports:
 * - app/features/workflows (edges): no driver, no drizzle, no db schema
 *   (only core imports tables), no integrations (core calls providers),
 *   no data-access (edges ask core for data through its per-area facades).
 * - core (domain): no framework imports, no driver; it receives a database
 *   handle as an argument and reaches the database through the data-access
 *   layer plus the tables from @/db/schema.
 * - data-access: the persistence layer core calls. It imports only the db
 *   schema, drizzle and its own modules (plus the layer-neutral pure helpers
 *   in @/core/shared); app/features may not import it directly (OD4-11).
 * - db: no imports from any other layer; opens no connection at import time.
 * - integrations: no app/ui/features; speaks to providers, not the database.
 * - ui: no core (except @/core/shared pure helpers), db, auth or integrations; components take data as props.
 * - design/system: the design system, outside src/. Presentational only: react and
 *   its own modules; it imports no app code, no database, no providers. src imports
 *   it only through the @design/* alias (never a deep relative path).
 * - Every file under src/ except src/env.ts is forbidden to read process.env.
 * - Only src/core/connectors/credentials.ts (plus tests and scripts/db/**) may
 *   import connector-credentials, and only allowed data-access/schema/test files
 *   may access connector.accessToken or connector.refreshToken directly.
 */
const restricted = (...names: string[]) =>
  names.map((group) => ({
    group: [group],
    message: 'Boundary rule: see AGENTS.md "Where things go".',
  }));

const connectorCredentialsRestriction = {
  regex: '(?:^|/)connector-credentials(?:\\.ts)?$',
  message:
    'Only src/core/connectors/credentials.ts may import connector-credentials. See AGENTS.md "Where things go".',
};

const processEnvRestriction = {
  object: 'process',
  property: 'env',
  message: 'Only src/env.ts reads process.env.',
};

const connectorCredentialPropertyRestrictions = [
  {
    object: 'connector',
    property: 'accessToken',
    message: 'Read and write connector credentials through src/core/connectors/credentials.ts.',
  },
  {
    object: 'connector',
    property: 'refreshToken',
    message: 'Read and write connector credentials through src/core/connectors/credentials.ts.',
  },
];

const edgeRestrictions = [
  ...restricted(
    'drizzle-orm',
    'drizzle-orm/*',
    'postgres',
    '@/db/schema*',
    '@/db/index',
    '@/integrations/*',
    // Data access is a core-internal layer (OD4-11): edges ask core for data,
    // through the per-area core data facades (src/core/<area>/data.ts).
    '@/data-access/*',
  ),
  connectorCredentialsRestriction,
];

const coreImportPatterns = [
  ...restricted(
    'next',
    'next/*',
    'react',
    'react-dom',
    'postgres',
    '@/app/*',
    '@/features/*',
    '@/ui/*',
    '@/workflows/*',
    // The emulated adapters live behind the integrations' dispatch:
    // core never imports src/emulated directly.
    '@/emulated/*',
    // Core talks to the database only through the data-access layer
    // and the schema (OD4-11): everything under '@/db/*' except
    // '@/db/schema' — the negation keeps the schema the one
    // allowed path.
  ),
  // The bare barrel. A regex entry, because a literal path inside
  // a group matches as a directory — and negation cannot
  // re-include the children of an ignored directory.
  {
    regex: '^@/db$',
    message:
      'Core imports tables from @/db/schema and queries through data-access, never the @/db barrel. See AGENTS.md "Where things go".',
  },
  {
    group: ['@/db/*', '!@/db/schema', '!@/db/schema/**'],
    message:
      'Core imports tables from @/db/schema and queries through data-access, never the @/db barrel. See AGENTS.md "Where things go".',
  },
];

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
  // Baseline credential-seam wall across src/: only
  // src/core/connectors/credentials.ts (plus tests and scripts/db/**) may
  // import connector-credentials.
  {
    files: ['src/**'],
    ignores: ['src/core/connectors/credentials.ts', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [connectorCredentialsRestriction] }],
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
          patterns: [
            ...restricted(
              'drizzle-orm',
              'drizzle-orm/*',
              'postgres',
              '@/db/schema*',
              '@/integrations/*',
              '@/data-access/*',
            ),
            connectorCredentialsRestriction,
          ],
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
    ignores: [
      'src/core/**/*.test.ts',
      'src/core/**/*.test.tsx',
      'src/core/connectors/credentials.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [...coreImportPatterns, connectorCredentialsRestriction],
        },
      ],
    },
  },
  // The credentials seam itself keeps every core boundary rule while being
  // the single production caller allowed to import connector-credentials.
  {
    files: ['src/core/connectors/credentials.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: coreImportPatterns,
        },
      ],
    },
  },
  // data-access: the persistence layer core calls (OD4-11). It may import
  // the schema, drizzle, its own modules and the layer-neutral pure helpers
  // in @/core/shared — nothing from the layers above it. Its *.db.test.ts
  // files are exempt (same carve-out as core's): they build the doubles and
  // fixtures themselves.
  {
    files: ['src/data-access/**'],
    ignores: ['src/data-access/**/*.test.ts', 'src/data-access/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...restricted(
              'next',
              'next/*',
              'react',
              'react-dom',
              'postgres',
              '@/app/*',
              '@/features/*',
              '@/ui/*',
              '@/workflows/*',
              '@/integrations/*',
              '@/emulated/*',
              '@/auth/*',
              '@/emails/*',
              '@/db/migrate',
            ),
            {
              group: ['@/core/*', '!@/core/shared', '!@/core/shared/**'],
              message:
                'data-access imports no core module; the only exception is the layer-neutral pure modules in @/core/shared. See AGENTS.md "Where things go".',
            },
            connectorCredentialsRestriction,
          ],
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
            connectorCredentialsRestriction,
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
          patterns: [
            ...restricted(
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
            connectorCredentialsRestriction,
          ],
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
            connectorCredentialsRestriction,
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
  // Only src/env.ts reads process.env, and only allowed data-access/schema/test
  // files may reference connector.accessToken or connector.refreshToken directly.
  {
    files: ['src/**'],
    ignores: ['src/env.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        processEnvRestriction,
        ...connectorCredentialPropertyRestrictions,
      ],
    },
  },
  {
    files: ['src/env.ts'],
    rules: {
      'no-restricted-properties': ['error', ...connectorCredentialPropertyRestrictions],
    },
  },
  {
    files: [
      'src/data-access/connector-credentials.ts',
      'src/data-access/connectors.ts',
      'src/data-access/setup.ts',
      'src/data-access/gmail-sync.ts',
      'src/db/schema/**',
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
    ],
    rules: {
      'no-restricted-properties': ['error', processEnvRestriction],
    },
  },
);
