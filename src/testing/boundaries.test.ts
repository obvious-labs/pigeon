import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ESLint, type Linter } from 'eslint';
import {
  CONVERSATION_STATUSES,
  CONNECTOR_KINDS,
  DRAFT_STATUSES,
  FEEDBACK_NOTE_STATUSES,
  FLOCK_STATUSES,
  INVOICE_STATUSES,
  INVITATION_STATUSES,
  ISSUE_STATUSES,
  PLAN_IDS,
} from '@/core/shared/enums';
import config from '../../eslint.config';

/** Repo root, derived so the test passes on any checkout path, not just this sandbox's. */
const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const fixturePath = (relative: string) => join(ROOT, relative);

/**
 * Proves the boundary rules bite: deliberately wrong imports fail, allowed
 * imports pass. Virtual files are linted from strings at src paths, so no
 * fixture files can rot the real source tree.
 */
async function lintAt(filePath: string, code: string): Promise<ESLint.LintResult> {
  const eslint = new ESLint({ overrideConfig: config as Linter.Config });
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) throw new Error(`ESLint returned no result for ${filePath}`);
  return result;
}

function messagesFor(result: ESLint.LintResult, ruleId: string): string[] {
  return result.messages.filter((m) => m.ruleId?.includes(ruleId)).map((m) => m.message);
}

describe('lint boundary rules', () => {
  it('an app file may import core', async () => {
    const result = await lintAt(
      fixturePath('src/app/page.test-fixture.ts'),
      `import { getEnv } from '@/env'\nexport const x = getEnv\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('an app file may not import the db schema or driver', async () => {
    const result = await lintAt(
      fixturePath('src/app/page.test-fixture.ts'),
      `import { organization } from '@/db/schema'\nimport postgres from 'postgres'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(2);
  });

  it('an api route may open the database handle but not the schema or driver', async () => {
    const result = await lintAt(
      fixturePath('src/app/api/example/route.ts'),
      `import { getDb } from '@/db/index'\nimport { organization } from '@/db/schema'\nimport postgres from 'postgres'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(2);
  });

  it('a core file may not import the driver', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import postgres from 'postgres'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('a core file may not import the framework', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { useRouter } from 'next/navigation'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports').length).toBeGreaterThan(0);
  });

  it('a db file may not import core', async () => {
    const result = await lintAt(
      fixturePath('src/db/index.test-fixture.ts'),
      `import { something } from '@/core/example'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('a db file may import the layer-neutral shared value domains', async () => {
    const result = await lintAt(
      fixturePath('src/db/schema/example.test-fixture.ts'),
      `import type { PlanId } from '@/core/shared/enums'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(0);
  });

  it('a core file may not import the emulated adapters — dispatch lives in integrations', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { createSlackDouble } from '@/emulated/slack-double'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('an app file may not import data-access directly — it goes through core (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/app/page.test-fixture.ts'),
      `import { getSubscription } from '@/data-access/billing'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('an api route may not import data-access directly either (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/app/api/example/route.ts'),
      `import { getConnectorByWidgetKey } from '@/data-access/inbox'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('a core file may import data-access — that is the persistence path (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { listFlocks } from '@/data-access/flocks'\nexport const x = listFlocks\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('a core file may not import the @/db barrel — only the schema (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { getDb } from '@/db'\nimport { migrate } from '@/db/migrate'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(2);
  });

  it('a core file may still import the db schema', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { organization } from '@/db/schema'\nexport const x = organization\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('a data-access file may not import core, the edges or providers (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/data-access/example.test-fixture.ts'),
      `import { something } from '@/core/billing/service'\nimport { page } from '@/app/page'\nimport { view } from '@/features/inbox/view'\nimport { connector } from '@/integrations/stripe'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(4);
  });

  it('a data-access file may import the schema, drizzle and the shared value domains (OD4-11)', async () => {
    const result = await lintAt(
      fixturePath('src/data-access/example.test-fixture.ts'),
      `import { organization } from '@/db/schema'\nimport { eq } from 'drizzle-orm'\nimport type { PlanId } from '@/core/shared/enums'\nexport const x = [eq, organization] as const\nexport type Y = PlanId\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('a design-system component may not import app code, the database or providers', async () => {
    const result = await lintAt(
      fixturePath('design/system/components/example.test-fixture.tsx'),
      `import { something } from '@/features/inbox/x'\nimport { organization } from '@/db/schema'\nimport { getDb } from '@/db/index'\nimport { answerOnArrival } from '@/core/ami/arrival'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(4);
  });

  it('a design-system component may import react', async () => {
    const result = await lintAt(
      fixturePath('design/system/components/example.test-fixture.tsx'),
      `import { useState } from 'react'\nexport const x = useState\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('a storybook story is dev tooling, outside the design zone', async () => {
    const result = await lintAt(
      fixturePath('design/system/stories/example.test-fixture.tsx'),
      `import { page } from '@/app/(app)/page'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(0);
  });

  it('a ui file may import the shared pure helpers', async () => {
    const result = await lintAt(
      fixturePath('src/ui/shell/example.test-fixture.ts'),
      `import { initialsOf } from '@/core/shared/names'\nexport const x = initialsOf\n`,
    );
    expect(result.errorCount).toBe(0);
  });

  it('a ui file may not import the rest of core', async () => {
    const result = await lintAt(
      fixturePath('src/ui/shell/example.test-fixture.ts'),
      `import { formatUsd } from '@/core/billing/plans'\n`,
    );
    expect(messagesFor(result, 'no-restricted-imports')).toHaveLength(1);
  });

  it('only src/env.ts reads process.env', async () => {
    const result = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `export const x = process.env.HOME\n`,
    );
    expect(messagesFor(result, 'no-restricted-properties')).toHaveLength(1);
  });

  it('src/env.ts itself is allowed to read process.env', async () => {
    const result = await lintAt(fixturePath('src/env.ts'), `export const x = process.env\n`);
    expect(messagesFor(result, 'no-restricted-properties')).toHaveLength(0);
  });

  it('blocks importing connector-credentials outside src/core/connectors/credentials.ts', async () => {
    const coreOffender = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `import { getConnectorCredentials } from '@/data-access/connector-credentials'\nexport const x = getConnectorCredentials\n`,
    );
    expect(messagesFor(coreOffender, 'no-restricted-imports')).toHaveLength(1);

    const dataAccessOffender = await lintAt(
      fixturePath('src/data-access/example.test-fixture.ts'),
      `import { getConnectorCredentials } from './connector-credentials'\nexport const x = getConnectorCredentials\n`,
    );
    expect(messagesFor(dataAccessOffender, 'no-restricted-imports')).toHaveLength(1);

    const appOffender = await lintAt(
      fixturePath('src/app/page.test-fixture.ts'),
      `import { getConnectorCredentials } from '@/data-access/connector-credentials'\nexport const x = getConnectorCredentials\n`,
    );
    expect(messagesFor(appOffender, 'no-restricted-imports').length).toBeGreaterThan(0);
  });

  it('allows src/core/connectors/credentials.ts to import connector-credentials while keeping core rules', async () => {
    const allowed = await lintAt(
      fixturePath('src/core/connectors/credentials.ts'),
      `import { getConnectorCredentials } from '@/data-access/connector-credentials'\nexport const x = getConnectorCredentials\n`,
    );
    expect(messagesFor(allowed, 'no-restricted-imports')).toHaveLength(0);

    const forbiddenCoreImport = await lintAt(
      fixturePath('src/core/connectors/credentials.ts'),
      `import { useRouter } from 'next/navigation'\nexport const x = useRouter\n`,
    );
    expect(messagesFor(forbiddenCoreImport, 'no-restricted-imports').length).toBeGreaterThan(0);

    const dbScriptAllowed = await lintAt(
      fixturePath('scripts/db/encrypt-credentials.ts'),
      `import { getConnectorCredentials } from '@/data-access/connector-credentials'\nexport const x = getConnectorCredentials\n`,
    );
    expect(messagesFor(dbScriptAllowed, 'no-restricted-imports')).toHaveLength(0);
  });

  it('blocks connector.accessToken and connector.refreshToken outside allowed data-access/schema/test files', async () => {
    const coreOffender = await lintAt(
      fixturePath('src/core/example.test-fixture.ts'),
      `declare const connector: { accessToken: string; refreshToken: string }\nexport const x = [connector.accessToken, connector.refreshToken]\n`,
    );
    expect(messagesFor(coreOffender, 'no-restricted-properties')).toHaveLength(2);

    const appOffender = await lintAt(
      fixturePath('src/app/page.test-fixture.ts'),
      `declare const connector: { accessToken: string; refreshToken: string }\nexport const x = [connector.accessToken, connector.refreshToken]\n`,
    );
    expect(messagesFor(appOffender, 'no-restricted-properties')).toHaveLength(2);

    const inboxDataAccessOffender = await lintAt(
      fixturePath('src/data-access/inbox.ts'),
      `declare const connector: { accessToken: string; refreshToken: string }\nexport const x = [connector.accessToken, connector.refreshToken]\n`,
    );
    expect(messagesFor(inboxDataAccessOffender, 'no-restricted-properties')).toHaveLength(2);
  });

  it('allows connector.accessToken and connector.refreshToken in permitted data-access, schema, and test files', async () => {
    for (const allowedPath of [
      'src/data-access/connector-credentials.ts',
      'src/data-access/connectors.ts',
      'src/data-access/setup.ts',
      'src/data-access/gmail-sync.ts',
      'src/db/schema/connectors.ts',
      'src/core/connectors/credentials.db.test.ts',
    ]) {
      const result = await lintAt(
        fixturePath(allowedPath),
        `declare const connector: { accessToken: string; refreshToken: string }\nexport const x = [connector.accessToken, connector.refreshToken]\n`,
      );
      expect(messagesFor(result, 'no-restricted-properties'), allowedPath).toHaveLength(0);
    }
  });
});

/**
 * Tree scans: the source-tree rules lint cannot see because they span
 * every file at once (OD4-12). Design-system code reaches src only through
 * the @design/* alias — never a deep relative path — and the closed word
 * sets the schema columns hold have one home, src/core/shared/enums.ts.
 */
const DESIGN_SPECIFIER = /(?:^|[\s'"])design\/system\//;

async function walkSources(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkSources(full)));
    } else if (/\.(?:test|stories)\.(?:ts|tsx)$/.test(entry.name)) {
      continue;
    } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

/** Every static import specifier: `from '...'` and side-effect `import '...'`. */
function importSpecifiers(code: string): string[] {
  const specifiers: string[] = [];
  for (const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*)['"]([^'"]+)['"]/g)) {
    const [, specifier] = match;
    if (specifier !== undefined) specifiers.push(specifier);
  }
  return specifiers;
}

describe('design alias and shared value domains', () => {
  it('no src file deep-relative-imports the design system — the @design/* alias only', async () => {
    const sources = await walkSources(resolve(ROOT, 'src'));
    expect(sources.length).toBeGreaterThan(100);
    const offenders: string[] = [];
    for (const file of sources) {
      const code = await readFile(file, 'utf8');
      for (const specifier of importSpecifiers(code)) {
        if (!specifier.startsWith('@design/') && DESIGN_SPECIFIER.test(specifier)) {
          offenders.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the shared tuples pin the value domains the typed columns hold', () => {
    expect(PLAN_IDS).toEqual(['fledgling', 'flock_trial', 'flock', 'airforce']);
    expect(CONNECTOR_KINDS).toEqual([
      'gmail',
      'slack',
      'chat_widget',
      'stripe',
      'notion',
      'github',
    ]);
    expect(CONVERSATION_STATUSES).toEqual([
      'needs_you',
      'waiting_on_customer',
      'set_aside',
      'done',
    ]);
    expect(DRAFT_STATUSES).toEqual([
      'draft',
      'pending_send',
      'sending',
      'sent',
      'failed',
      'set_aside',
    ]);
    expect(INVOICE_STATUSES).toEqual(['paid', 'open', 'void', 'uncollectible']);
    expect(FLOCK_STATUSES).toEqual(['in_the_air', 'landed', 'dismissed']);
    expect(ISSUE_STATUSES).toEqual(['investigating', 'in_review', 'shipped']);
    expect(FEEDBACK_NOTE_STATUSES).toEqual(['received', 'planned', 'fixed']);
    expect(INVITATION_STATUSES).toEqual(['pending', 'accepted']);
  });

  it('the closed word sets have one home, and every typed column draws on it', async () => {
    // The single home exists; no file outside it declares these unions.
    const sharedPath = join(ROOT, 'src/core/shared/enums.ts');
    const shared = await readFile(sharedPath, 'utf8');
    expect(shared).toContain('export const CONNECTOR_KINDS');
    const sources = await walkSources(resolve(ROOT, 'src'));
    for (const file of sources) {
      if (file === sharedPath) continue;
      const code = await readFile(file, 'utf8');
      const declared = code.match(
        /export type (?:PlanId|ConnectorKind|ConversationStatus|DraftStatus|InvoiceStatus|FlockStatus|IssueStatus|InvitationStatus|FeedbackNoteStatus)\s*=[^;]/,
      );
      expect(declared, `${file}: duplicate union home: ${declared?.[0] ?? ''}`).toBeNull();
    }

    // Wherever a schema column is $type'd, the type comes from the shared module.
    const schemaDir = join(ROOT, 'src/db/schema');
    for (const name of await readdir(schemaDir)) {
      const file = join(schemaDir, name);
      const code = await readFile(file, 'utf8');
      const typedColumns = code.match(/text\('[^']+'\)\.$type</g) ?? [];
      if (typedColumns.length === 0) continue;
      expect(
        code.includes("'@/core/shared/enums'"),
        `${file}: $type columns import from @/core/shared/enums`,
      ).toBe(true);
    }
  });
});
