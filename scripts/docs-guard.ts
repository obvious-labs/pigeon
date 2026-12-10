/**
 * The docs guard: two checks over the same generator the site builds from
 * (scripts/docs-build.ts, via pnpm docs:build). It fails CI when
 *
 * (a) the committed src/app/(site)/docs/_content.ts is stale, i.e. a fresh
 *     render of the allowlisted markdown differs from it by a single byte, or
 * (b) any rendered source or the generated file carries an internal work
 *     order or artifact id (todo_xxx, OD-10, DB-2, art_xxx, woc_xxx), which
 *     must never reach the public docs pages.
 *
 * Run by scripts/docs-guard.test.ts (the unit project), which is how it lands
 * in CI with `pnpm test`; run it by hand with
 * `pnpm vitest run scripts/docs-guard.test.ts`.
 */
import { readFile } from 'node:fs/promises';

import {
  buildDocsData,
  docsOutputFile,
  renderContentFile,
  repoRoot,
  type DocsData,
} from './docs-build';

/** Every rendered doc's repository path and raw markdown, in allowlist order. */
export type RenderedSource = { repoPath: string; markdown: string };

/** Reads the raw markdown behind every page the generator would render. */
export async function renderedSources(): Promise<RenderedSource[]> {
  const data: DocsData = await buildDocsData();
  const sources: RenderedSource[] = [];
  for (const doc of data.docs) {
    sources.push({
      repoPath: doc.repoPath,
      markdown: await readFile(`${repoRoot}/${doc.repoPath}`, 'utf8'),
    });
  }
  return sources;
}

/**
 * Ids a self-hoster must never see: work order criterion ids and their
 * families, work order and artifact ids, and the checker finding ids
 * (woc_...). An escaped variant (\bDB-2) counts too, so a regex or JSON
 * encoding cannot smuggle one past the guard.
 */
export const INTERNAL_ID_PATTERNS: RegExp[] = [
  /\btodo_[A-Za-z0-9]+/,
  /\bOD-?\d+/,
  /\bDB-\d+/,
  /\bart_[A-Za-z0-9]+/,
  /\bwoc_[A-Za-z0-9]+/,
];

/** Every internal id found in the text, in first-appearance order. */
export function findInternalIds(text: string): string[] {
  const hits = new Set<string>();
  for (const pattern of INTERNAL_ID_PATTERNS) {
    for (const match of text.matchAll(new RegExp(pattern.source, 'g'))) {
      hits.add(match[0]);
    }
  }
  return [...hits];
}

/**
 * One message per kind of failure, naming the file and the exact hit, so the
 * fix is obvious from the CI log alone.
 */
export type DocsGuardFinding =
  | { kind: 'stale'; detail: string }
  | { kind: 'internal-id'; file: string; id: string; where: 'generated' | 'source' }
  | { kind: 'em-dash'; file: string; where: 'generated' | 'source' };

/**
 * Overrides for the tests: a stale or leaking fixture can be injected without
 * touching the committed file on disk. Unset means check the real thing.
 */
export type DocsGuardOptions = { committedContent?: string; sources?: RenderedSource[] };

/** Renders the docs fresh and diffs every check against what is committed. */
export async function runDocsGuard(options: DocsGuardOptions = {}): Promise<DocsGuardFinding[]> {
  const findings: DocsGuardFinding[] = [];

  const data = await buildDocsData();
  const rendered = renderContentFile(data);
  const fresh = rendered.header + rendered.types + rendered.body;
  const committed = options.committedContent ?? (await readFile(docsOutputFile, 'utf8'));
  if (fresh !== committed) {
    findings.push({
      kind: 'stale',
      detail:
        'src/app/(site)/docs/_content.ts is stale: run `pnpm docs:build` and commit the regenerated file. ' +
        `The fresh render is ${fresh.length} bytes, the committed file is ${committed.length} bytes.`,
    });
  }

  for (const id of findInternalIds(committed)) {
    findings.push({
      kind: 'internal-id',
      file: 'src/app/(site)/docs/_content.ts',
      id,
      where: 'generated',
    });
  }
  if (/\u2014/.test(committed)) {
    findings.push({ kind: 'em-dash', file: 'src/app/(site)/docs/_content.ts', where: 'generated' });
  }
  for (const source of options.sources ?? (await renderedSources())) {
    for (const id of findInternalIds(source.markdown)) {
      findings.push({ kind: 'internal-id', file: source.repoPath, id, where: 'source' });
    }
    if (/\u2014/.test(source.markdown)) {
      findings.push({ kind: 'em-dash', file: source.repoPath, where: 'source' });
    }
  }

  return findings;
}
