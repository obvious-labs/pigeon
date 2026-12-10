/**
 * The docs markdown parser: pure functions from markdown text to typed
 * blocks, shared by the generator (scripts/docs-build.ts) and its tests.
 * No filesystem writes and no entry-point side effects live here, so the
 * module can be imported under test.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GITHUB_URL } from '../src/app/(site)/links';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = path.join(repoRoot, 'docs');

/** Inline markdown, pre-resolved: links carry their final site or absolute href. */
export type InlineSpan =
  | { kind: 'text'; text: string; bold?: boolean; italic?: boolean }
  | { kind: 'code'; text: string }
  | { kind: 'link'; href: string; text: string };

export type ParsedBlock =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'paragraph'; spans: InlineSpan[] }
  | { kind: 'list'; ordered: boolean; items: InlineSpan[][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'table'; head: InlineSpan[][]; rows: InlineSpan[][][] }
  | { kind: 'hr' };

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/** Inline markdown to plain text (code spans, links, emphasis flattened). */
export function inlineText(text: string): string {
  return typographic(
    text
      .replace(/\[([^\]]*)\]\(([^)]+)\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`/g, ''),
  );
}

/**
 * Prose apostrophes render curly (Q-10): every straight U+0027 in doc prose
 * becomes U+2019. Applied to text spans, link labels, headings and summaries
 * only — code spans and code blocks stay verbatim, byte for byte.
 */
function typographic(text: string): string {
  return text.replace(/'/g, '’');
}

/**
 * Rewrites a relative markdown link against the file's location to a site
 * path. Links that leave docs/ (CONTRIBUTING.md, AGENTS.md, ...) point at
 * the file on GitHub instead of a site 404. Absolute, anchor and mailto
 * hrefs pass through.
 */
export function resolveRelativeLink(href: string, fileDir: string): string {
  if (/^(\/|#|https?:|mailto:)/.test(href)) return href;
  const target = path.resolve(fileDir, href);
  const rel = path.relative(docsDir, target);
  if (rel.startsWith('..')) {
    const repoRel = path.relative(repoRoot, target);
    return `${GITHUB_URL}/blob/main/${repoRel}`;
  }
  // A non-markdown target inside docs/ (e.g. the decisions/ folder) has no
  // page: GitHub hosts it.
  if (!rel.endsWith('.md')) {
    return `${GITHUB_URL}/tree/main/docs/${rel}`;
  }
  // README.md itself is /docs; every other file drops its .md extension.
  const site = rel === 'README.md' ? [] : rel.replace(/\.md$/, '').split('/');
  return `/docs${site.length > 0 ? `/${site.join('/')}` : ''}`;
}

export function parseInlineSpans(text: string, fileDir: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  // Links (label may hold code ticks), then code spans, then bold, then italic.
  const pattern = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) {
      spans.push({ kind: 'text', text: typographic(text.slice(last, match.index)) });
    }
    if (match[2] !== undefined) {
      const href = resolveRelativeLink(match[2]!, fileDir);
      spans.push({ kind: 'link', href, text: inlineText(match[1]!) });
    } else if (match[3] !== undefined) {
      spans.push({ kind: 'code', text: match[3]! });
    } else if (match[4] !== undefined) {
      spans.push({ kind: 'text', text: typographic(match[4]!), bold: true });
    } else if (match[5] !== undefined) {
      spans.push({ kind: 'text', text: typographic(match[5]!), italic: true });
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) spans.push({ kind: 'text', text: typographic(text.slice(last)) });
  return spans;
}

function isBlockOpener(line: string): boolean {
  return (
    line.startsWith('#') ||
    line.startsWith('|') ||
    line.startsWith('```') ||
    /^[-*]\s/.test(line) ||
    /^\d+\.\s/.test(line) ||
    /^---+\s*$/.test(line)
  );
}

export function parseBlocks(markdown: string, fileDir: string): ParsedBlock[] {
  const lines = markdown.split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    if (line.startsWith('#')) {
      const level = line.match(/^#+/)![0].length;
      const text = inlineText(line.replace(/^#+\s*/, ''));
      blocks.push({ kind: 'heading', level, text, id: slugify(text) });
      i += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.startsWith('```')) {
        body.push(lines[i]!);
        i += 1;
      }
      i += 1; // closing fence
      blocks.push({ kind: 'code', lang, text: body.join('\n') });
      continue;
    }

    if (line.startsWith('|')) {
      const rows: InlineSpan[][][] = [];
      while (i < lines.length && lines[i]!.startsWith('|')) {
        const cells = lines[i]!.split('|')
          .slice(1, -1)
          .map((c) => parseInlineSpans(c.trim(), fileDir));
        const cellText = (spans: InlineSpan[]) => spans.map((s) => s.text).join('');
        if (!cells.every((c) => /^-{3,}$/.test(cellText(c)) || cellText(c) === ''))
          rows.push(cells);
        i += 1;
      }
      const [head, ...rest] = rows;
      blocks.push({ kind: 'table', head: head ?? [], rows: rest });
      continue;
    }

    if (/^[-*]\s/.test(line) || /^\d+\.\s/.test(line)) {
      const ordered = /^\d/.test(line);
      const items: InlineSpan[][] = [];
      while (
        i < lines.length &&
        (/^[-*]\s/.test(lines[i]!) ||
          /^\d+\.\s/.test(lines[i]!) ||
          // A two-space indented line continues the previous item (soft wrap).
          (items.length > 0 && /^\s{2,}\S/.test(lines[i]!)))
      ) {
        if (/^[-*]\s/.test(lines[i]!) || /^\d+\.\s/.test(lines[i]!)) {
          const item = lines[i]!.replace(/^[-*]\s|^\d+\.\s/, '');
          items.push(parseInlineSpans(item, fileDir));
        } else {
          // Soft-wrapped continuation: run the same inline pass as the
          // opening line, so a link (or code span) wrapped onto its own
          // line parses instead of rendering as literal markdown.
          const spans = parseInlineSpans(lines[i]!.trim(), fileDir);
          const first = spans[0];
          if (first !== undefined && first.kind === 'text') {
            first.text = ` ${first.text}`;
          } else {
            spans.unshift({ kind: 'text', text: ' ' });
          }
          items[items.length - 1]!.push(...spans);
        }
        i += 1;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    if (/^---+\s*$/.test(line)) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Paragraph: gather until a blank line or another block opener.
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== '' && !isBlockOpener(lines[i]!)) {
      para.push(lines[i]!);
      i += 1;
    }
    // An HTML comment is an internal note (TODO(open-source)…), never
    // public copy: comment-only paragraphs stay off the site.
    const joined = para.join(' ').trim();
    if (joined.startsWith('<!--') && joined.endsWith('-->')) continue;
    blocks.push({ kind: 'paragraph', spans: parseInlineSpans(joined, fileDir) });
  }
  return blocks;
}

/** The h1, or the first paragraph's first line if there is no h1. */
export function extractTitle(blocks: ParsedBlock[]): string {
  const h1 = blocks.find((b) => b.kind === 'heading' && b.level === 1);
  if (h1 && h1.kind === 'heading') return h1.text;
  const para = blocks.find((b) => b.kind === 'paragraph');
  return para && para.kind === 'paragraph'
    ? inlineText(para.spans.map((s) => s.text).join(''))
    : '(untitled)';
}
