import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ESLint, type Linter } from 'eslint';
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
});
