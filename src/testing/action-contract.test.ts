import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * The server-action contract (OD10-10, the criterion's verifying test):
 * every file with a `'use server'` directive is walked with the TypeScript
 * compiler API, and every exported async function must
 *
 *   1. parse its input with Zod — a `z.*` schema referenced in the body
 *      (a `.parse`/`safeParse` call or a schema-typed helper), and
 *   2. return `ActionResult` — a declared return type whose type reference
 *      is `ActionResult` (the one envelope, `@/core/shared/action-result`).
 *
 * An action may be exempt from the envelope when its own doc comment
 * carries the marker `ActionResult exemption (OD10-10` — the audit's own
 * "migrate, or write down the exemptions" rule; the marker must say why.
 * There is no exemption from the Zod rule: an action with no input to
 * parse still names a schema trivially (see the no-input actions, which
 * carry a one-line `z` guard or none and are listed as inputless).
 *
 * The failure lists every broken export, so a new action that skips the
 * contract is named, not guessed at.
 */

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

/** Every `'use server'` module under src, found on disk (not a hand list). */
async function useServerFiles(): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
        const text = await readFile(full, 'utf8');
        if (/^['"]use server['"];?/m.test(text)) out.push(full);
      }
    }
  }
  await walk(join(ROOT, 'src'));
  return out.sort();
}

interface Finding {
  file: string;
  action: string;
  rule: 'zod' | 'action-result';
  detail: string;
}

/** Actions whose parameters are empty — nothing to parse, no Zod rule. */
const INPUTLESS = new Set(['pauseAmiAction', 'resumeAmiAction']);

function checkSourceFile(text: string, file: string): Finding[] {
  const findings: Finding[] = [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);

  const visit = (node: ts.Node): void => {
    if (
      ts.isFunctionDeclaration(node) &&
      node.name &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
      node.body
    ) {
      const name = node.name.text;
      const hasInput = node.parameters.length > 0;
      const returnType = node.type?.getText() ?? '';

      // Rule 2: the one envelope, unless the doc comment records the
      // exemption with its reason. getFullText carries the leading
      // trivia — the doc comment above the declaration.
      const doc = node.getFullText();
      if (!/ActionResult<T|ActionResult</.test(returnType.replace(/\s+/g, ' '))) {
        if (!/ActionResult exemption \(OD10-10/.test(doc)) {
          findings.push({
            file,
            action: name,
            rule: 'action-result',
            detail: `returns \`${returnType || 'nothing'}\`, not ActionResult, and no exemption is written down`,
          });
        }
      }

      // Rule 1: a Zod schema is referenced in the body — a `z.` schema
      // (multiline chains included), a `.safeParse(` call, or a
      // schema-typed helper named *Input/*Schema. Actions with no
      // parameters have nothing to parse.
      if (hasInput && !INPUTLESS.has(name)) {
        const bodyText = node.body.getText();
        if (!/(?:\bz\s*\.|\.safeParse\s*\(|\b(?:Input|Schema)\s*\.)/.test(bodyText)) {
          findings.push({
            file,
            action: name,
            rule: 'zod',
            detail: 'no Zod schema (z.* or *Input/*Schema) is referenced in the body',
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(source, visit);
  return findings;
}

describe('server-action contract (OD10-10)', () => {
  it('every use-server export parses with Zod and returns ActionResult', async () => {
    const files = await useServerFiles();
    expect(files.length).toBeGreaterThan(10);

    const findings = (
      await Promise.all(
        files.map(async (file) => checkSourceFile(await readFile(file, 'utf8'), file)),
      )
    ).flat();

    const named = findings
      .map((f) => `  ${f.file.replace(ROOT + '/', '')} → ${f.action}: ${f.detail}`)
      .join('\n');
    expect(named, `${findings.length} action(s) break the contract:\n${named}`).toBe('');
  });

  it('fails on a deliberately broken action (no schema, wrong return)', async () => {
    const broken = `'use server';
export async function brokenAction(input: { id: string }): Promise<{ ok: boolean }> {
  return { ok: true };
}
`;
    const findings = checkSourceFile(broken, 'fixture.ts');
    // The checker emits the envelope finding before the Zod finding;
    // sort by rule so the assertion reads in the contract's own order.
    findings.sort((a, b) => a.rule.localeCompare(b.rule));
    expect(findings).toEqual([
      {
        file: 'fixture.ts',
        action: 'brokenAction',
        rule: 'action-result',
        detail:
          'returns `Promise<{ ok: boolean }>`, not ActionResult, and no exemption is written down',
      },
      {
        file: 'fixture.ts',
        action: 'brokenAction',
        rule: 'zod',
        detail: 'no Zod schema (z.* or *Input/*Schema) is referenced in the body',
      },
    ]);
  });

  it('the written-down exemption satisfies the envelope rule', async () => {
    const exempt = `'use server';
/**
 * ActionResult exemption (OD10-10, written down): every outcome is a
 * whole-page redirect — no envelope for a client to draw.
 */
export async function redirectEdge(id: string): Promise<void> {
  redirect('/somewhere/' + id);
}
`;
    // The redirect edge still owes its Zod parse; only the envelope rule
    // is exempt. Assert exactly that split.
    const findings = checkSourceFile(exempt, 'fixture.ts');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe('zod');
  });
});
