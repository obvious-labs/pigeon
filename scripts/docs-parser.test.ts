/**
 * Regression tests for the docs parser's inline passes (see task
 * todo_l1CZuYqC): a soft-wrapped list continuation line and a table cell
 * must run the same inline parse as a first line or paragraph, so a link
 * there renders as a link instead of literal markdown.
 */
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { GITHUB_URL } from '../src/app/(site)/links';
import { parseBlocks, spanText, type InlineSpan } from './docs-parser';

const docsDir = path.resolve(import.meta.dirname, '../docs');

const textOf = (spans: InlineSpan[]) => spans.map(spanText).join('');

describe('parseBlocks list items', () => {
  it('parses a link on a soft-wrapped continuation line (architecture regression)', () => {
    const blocks = parseBlocks(
      [
        '- Architecture decisions live in the docs',
        '  (see [CONTRIBUTING.md](../CONTRIBUTING.md#database-changes)) for rules.',
      ].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    expect(list?.kind).toBe('list');
    if (list?.kind !== 'list') return;
    const item = list.items[0]!;
    const link = item.find((s) => s.kind === 'link');
    expect(link).toMatchObject({
      kind: 'link',
      href: `${GITHUB_URL}/blob/main/CONTRIBUTING.md#database-changes`,
      text: 'CONTRIBUTING.md',
    });
    // No literal markdown survives in the rendered text.
    expect(textOf(item)).not.toContain('](');
    expect(textOf(item)).toBe(
      'Architecture decisions live in the docs (see CONTRIBUTING.md) for rules.',
    );
  });

  it('parses a code span on a soft-wrapped continuation line', () => {
    const blocks = parseBlocks(
      ['- Clean up with', '  `pnpm docs:build` first.'].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    expect(list.items[0]).toContainEqual({ kind: 'code', text: 'pnpm docs:build' });
    expect(list.items[0]!.some((s) => s.kind === 'text' && s.text.includes('`'))).toBe(false);
  });

  it('still joins a plain-text continuation with a leading space', () => {
    const blocks = parseBlocks(['- alpha', '  beta gamma'].join('\n'), docsDir);
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    expect(textOf(list.items[0]!)).toBe('alpha beta gamma');
  });

  it('still parses a link on a list item\u2019s first line', () => {
    const blocks = parseBlocks('- See [the guide](getting-started.md) first.', docsDir);
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    expect(list.items[0]).toContainEqual({
      kind: 'link',
      href: '/docs/getting-started',
      text: 'the guide',
    });
  });
});

describe('parseBlocks emphasis boundaries', () => {
  it('parses a code span nested inside a bold opener (getting-started EnvError bullet)', () => {
    const blocks = parseBlocks(
      [
        '- **`EnvError: Live credential … is set while APP_ENV is sandbox`.** A key',
        '  starting with `sk_live_` is in your environment.',
      ].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    const item = list.items[0]!;
    expect(item).toContainEqual({
      kind: 'code',
      text: 'EnvError: Live credential … is set while APP_ENV is sandbox',
      bold: true,
    });
    // No literal backticks survive in the rendered text.
    expect(item.some((s) => s.kind === 'text' && s.text.includes('`'))).toBe(false);
    // The trailing period after the code span stays bold.
    expect(item[1]).toMatchObject({ kind: 'text', text: '.', bold: true });
  });

  it('parses a code span inside a bold opener that ends a sentence (build-lessons)', () => {
    const blocks = parseBlocks(
      ['- **Never run `pnpm db:reset` against the production database.** It truncates'].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    const item = list.items[0]!;
    expect(item).toContainEqual({ kind: 'code', text: 'pnpm db:reset', bold: true });
    expect(item.some((s) => s.kind === 'text' && s.text.includes('`'))).toBe(false);
    expect(item.some((s) => s.kind === 'text' && s.text.includes('**'))).toBe(false);
  });

  it('parses a bold marker that spans a soft-wrapped continuation line (build-lessons eighth bullet)', () => {
    const blocks = parseBlocks(
      [
        '- **A person-directed action must not borrow the intake pipeline\u2019s verdict',
        '  steps.** "Ask Ami for a starting point" ran the full answer pipeline.',
      ].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    const item = list.items[0]!;
    const first = item[0]!;
    expect(first).toMatchObject({ kind: 'text', bold: true });
    expect(spanText(first).startsWith('A person-directed action')).toBe(true);
    expect(spanText(first).endsWith('steps.')).toBe(true);
    // No literal asterisks survive anywhere in the item.
    expect(item.some((s) => s.kind === 'text' && s.text.includes('**'))).toBe(false);
    expect(item.some((s) => s.kind === 'text' && !s.bold && s.text.includes('Ask Ami'))).toBe(true);
  });

  it('parses a code span whose markers cross a soft wrap inside a list item', () => {
    const blocks = parseBlocks(['- Run `pnpm', '  db:reset` first.'].join('\n'), docsDir);
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    expect(list.items[0]).toContainEqual({ kind: 'code', text: 'pnpm db:reset' });
    expect(list.items[0]!.some((s) => s.kind === 'text' && s.text.includes('`'))).toBe(false);
  });
});

describe('parseBlocks bold containing italic', () => {
  it('parses the build-lessons JSX-comment bullet: bold lead-in containing italic and code', () => {
    const blocks = parseBlocks(
      [
        '- **A JSX comment only works *inside* JSX (todo_HOnD9Evg).** Above the root',
        '  element the braces parse as an object literal followed by a second expression',
        '  ("Expected `,` or `)` but found `Identifier`"); a comment that explains a whole',
        '  element belongs above `return (` as plain `//` lines, and `{/* … */}` belongs',
        '  between children. The same trap in reverse: a raw `//` line inside JSX needs',
        '  conversion to `{/* … */}` when moved across the root.',
      ].join('\n'),
      docsDir,
    );
    const list = blocks.find((b) => b.kind === 'list');
    if (list?.kind !== 'list') return;
    const item = list.items[0]!;
    // The bold run parses: lead-in text, nested italic, and trailing text all bold.
    expect(item[0]).toMatchObject({ kind: 'text', text: 'A JSX comment only works ', bold: true });
    expect(item).toContainEqual({ kind: 'text', text: 'inside', bold: true, italic: true });
    expect(item).toContainEqual({ kind: 'text', text: ' JSX (todo_HOnD9Evg).', bold: true });
    // No literal asterisks or backticks survive anywhere in the item.
    expect(
      item.some((s) => s.kind === 'text' && (s.text.includes('*') || s.text.includes('`'))),
    ).toBe(false);
    // Code spans after the bold run closes stay code, unbolded.
    expect(item).toContainEqual({ kind: 'code', text: '{/* … */}' });
    expect(item).toContainEqual({ kind: 'code', text: 'Identifier' });
  });

  it('parses a minimal bold run wrapping an italic span', () => {
    const blocks = parseBlocks('before **bold *slanted* after** tail', docsDir);
    const para = blocks.find((b) => b.kind === 'paragraph');
    if (para?.kind !== 'paragraph') return;
    expect(para.spans[0]).toMatchObject({ kind: 'text', text: 'before ' });
    expect(para.spans[1]).toMatchObject({ kind: 'text', text: 'bold ', bold: true });
    expect(para.spans[2]).toMatchObject({
      kind: 'text',
      text: 'slanted',
      bold: true,
      italic: true,
    });
    expect(para.spans[3]).toMatchObject({ kind: 'text', text: ' after', bold: true });
    expect(para.spans[4]).toMatchObject({ kind: 'text', text: ' tail' });
    expect(para.spans.some((s) => s.kind === 'text' && s.text.includes('*'))).toBe(false);
  });

  it('parses bold containing italic containing a code span', () => {
    // The italic closes inside the bold body; a `***` triple closer is a
    // CommonMark boundary (bold+italic opener) the parser does not model and
    // no doc uses.
    const blocks = parseBlocks('**outer *middle `inner` end* after** tail', docsDir);
    const para = blocks.find((b) => b.kind === 'paragraph');
    if (para?.kind !== 'paragraph') return;
    expect(para.spans[0]).toMatchObject({ kind: 'text', text: 'outer ', bold: true });
    expect(para.spans).toContainEqual({ kind: 'code', text: 'inner', bold: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: 'middle ', bold: true, italic: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: ' end', bold: true, italic: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: ' after', bold: true });
    expect(para.spans[para.spans.length - 1]).toMatchObject({ kind: 'text', text: ' tail' });
    expect(
      para.spans.some((s) => s.kind === 'text' && (s.text.includes('*') || s.text.includes('`'))),
    ).toBe(false);
  });
});

describe('parseBlocks code spans containing asterisks (DOC-3)', () => {
  it('keeps a code span containing asterisks intact inside an italic run', () => {
    const blocks = parseBlocks('use *plain* and *emphasized `{/* … */}` tail* here', docsDir);
    const para = blocks.find((b) => b.kind === 'paragraph');
    if (para?.kind !== 'paragraph') return;
    // The emphasis pass must never scan inside a code span: the chip survives
    // whole, with its asterisks.
    expect(para.spans).toContainEqual({ kind: 'code', text: '{/* … */}' });
    expect(para.spans).toContainEqual({ kind: 'text', text: 'plain', italic: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: 'emphasized ', italic: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: ' tail', italic: true });
    const joined = para.spans.map(spanText).join('');
    // The chip's asterisks survive verbatim — no emphasis pass stripped them.
    expect(joined).toContain('{/* … */}');
    expect(para.spans.some((s) => s.kind === 'text' && s.text.includes('*'))).toBe(false);
  });

  it('keeps a code span containing asterisks intact inside a bold run', () => {
    const blocks = parseBlocks('**wrap `{/* x */}` end** tail', docsDir);
    const para = blocks.find((b) => b.kind === 'paragraph');
    if (para?.kind !== 'paragraph') return;
    expect(para.spans).toContainEqual({ kind: 'code', text: '{/* x */}', bold: true });
    expect(para.spans[0]).toMatchObject({ kind: 'text', text: 'wrap ', bold: true });
    expect(para.spans).toContainEqual({ kind: 'text', text: ' end', bold: true });
    expect(
      para.spans.some((s) => s.kind === 'text' && (s.text.includes('*') || s.text.includes('`'))),
    ).toBe(false);
  });
});

describe('parseBlocks images (OD-11 deploy badge)', () => {
  it('parses an image into an image span, not literal markdown', () => {
    const blocks = parseBlocks('![Deploy with Vercel](https://vercel.com/button)\n', docsDir);
    const para = blocks.find((b) => b.kind === 'paragraph');
    expect(para?.kind).toBe('paragraph');
    if (para?.kind !== 'paragraph') return;
    expect(para.spans).toEqual([
      { kind: 'image', src: 'https://vercel.com/button', alt: 'Deploy with Vercel' },
    ]);
  });

  it('parses a linked image with its outer href (the badge shape)', () => {
    const blocks = parseBlocks(
      '[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone)',
      docsDir,
    );
    const para = blocks.find((b) => b.kind === 'paragraph');
    if (para?.kind !== 'paragraph') return;
    expect(para.spans).toEqual([
      {
        kind: 'image',
        src: 'https://vercel.com/button',
        alt: 'Deploy with Vercel',
        href: 'https://vercel.com/new/clone',
      },
    ]);
  });
});

describe('parseBlocks tables', () => {
  it('keeps a link in a table cell (latent OD-11 part 2 blocker)', () => {
    const blocks = parseBlocks(
      [
        '| Connector | Callback URL |',
        '| --- | --- |',
        '| Slack | [Slack docs](https://api.slack.com/apps) |',
        '| Gmail | see [self-hosting](self-hosting.md) |',
      ].join('\n'),
      docsDir,
    );
    const table = blocks.find((b) => b.kind === 'table');
    expect(table?.kind).toBe('table');
    if (table?.kind !== 'table') return;
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]![1]).toContainEqual({
      kind: 'link',
      href: 'https://api.slack.com/apps',
      text: 'Slack docs',
    });
    expect(table.rows[1]![1]).toContainEqual({
      kind: 'link',
      href: '/docs/self-hosting',
      text: 'self-hosting',
    });
    // No literal markdown survives in any cell.
    for (const row of table.rows) {
      for (const cell of row) expect(textOf(cell)).not.toContain('](');
    }
  });

  it('drops the separator row and keeps plain text cells', () => {
    const blocks = parseBlocks(
      ['| Tool | Version |', '| --- | --- |', '| Node.js | 24.x |'].join('\n'),
      docsDir,
    );
    const table = blocks.find((b) => b.kind === 'table');
    if (table?.kind !== 'table') return;
    expect(table.head.map(textOf)).toEqual(['Tool', 'Version']);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]!.map(textOf)).toEqual(['Node.js', '24.x']);
  });
});
