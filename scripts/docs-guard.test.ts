/**
 * The docs guard, wired into CI: the unit project's test glob over scripts/
 * runs this, so a stale _content.ts, an internal criterion id, or an em dash
 * reaching the public docs pages fails the same `pnpm test` CI runs.
 *
 * The guard itself lives in scripts/docs-guard.ts and runs beside
 * scripts/docs-build.ts, the generator that renders the markdown.
 */
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

import { findInternalIds, runDocsGuard, type RenderedSource } from './docs-guard';

describe('docs guard', () => {
  it('passes on a clean tree: _content.ts fresh, no internal ids, no em dashes', async () => {
    const findings = await runDocsGuard();
    expect(findings).toEqual([]);
  });

  it('fails when _content.ts is stale relative to its markdown sources', async () => {
    const committed = await readFile(
      new URL('../src/app/(site)/docs/_content.ts', import.meta.url),
      'utf8',
    );
    const stale = committed.replace('Pigeon', 'Stale fixture marks this file');
    const findings = await runDocsGuard({ committedContent: stale });
    expect(findings).toContainEqual({ kind: 'stale', detail: expect.stringContaining('stale') });
  });

  it('fails when the generated file carries an internal id', async () => {
    const committed = await readFile(
      new URL('../src/app/(site)/docs/_content.ts', import.meta.url),
      'utf8',
    );
    const leaking = committed.replace(
      'Session signing secret. Generate with',
      'Session signing secret for DB-2. Generate with',
    );
    const findings = await runDocsGuard({ committedContent: leaking });
    expect(findings).toContainEqual(
      expect.objectContaining({ kind: 'internal-id', id: 'DB-2', where: 'generated' }),
    );
  });

  it('fails when a rendered source carries an internal id', async () => {
    const sources: RenderedSource[] = [
      {
        repoPath: 'docs/self-hosting.md',
        markdown: 'Preview and production refuse to boot without it (DB-2).',
      },
    ];
    const findings = await runDocsGuard({ sources });
    expect(findings).toContainEqual(
      expect.objectContaining({
        kind: 'internal-id',
        file: 'docs/self-hosting.md',
        id: 'DB-2',
        where: 'source',
      }),
    );
  });

  it('fails when a rendered source or the generated file carries an em dash', async () => {
    const sources: RenderedSource[] = [
      {
        repoPath: 'docs/build-lessons.md',
        markdown: 'a refusal wearing a costume — Resend rejects it',
      },
    ];
    const findings = await runDocsGuard({ sources });
    expect(findings).toContainEqual(
      expect.objectContaining({ kind: 'em-dash', file: 'docs/build-lessons.md', where: 'source' }),
    );
  });

  it('catches every internal-id shape the brief lists', () => {
    const hits = findInternalIds(
      'ping todo_AbC123 before merging; criterion OD-10; its cousin OD10; the two marked boot (DB-2); spec art_95Eoj2m0 owns this',
    );
    expect(hits).toContain('todo_AbC123');
    expect(hits).toContain('OD-10');
    expect(hits).toContain('DB-2');
    expect(hits).toContain('art_95Eoj2m0');
    expect(hits).toContain('OD10');
  });

  it('does not flag prose that merely looks numeric', () => {
    expect(findInternalIds('RFC 5322, section 4')).toEqual([]);
    expect(findInternalIds('decision 0019')).toEqual([]);
    expect(findInternalIds('Postgres 23505')).toEqual([]);
    expect(findInternalIds('minified #441 with a hash')).toEqual([]);
    expect(findInternalIds('wcag 2.5.8')).toEqual([]);
    expect(findInternalIds('issue 212 and PR 219')).toEqual([]);
  });
});
