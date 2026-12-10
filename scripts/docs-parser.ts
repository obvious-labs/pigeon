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
  | { kind: 'code'; text: string; bold?: boolean }
  | { kind: 'link'; href: string; text: string }
  | { kind: 'image'; src: string; alt: string; href?: string };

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
  // Park code spans first: emphasis replaces must never scan the asterisks
  // inside a code span's content (DOC-3). Parked content is restored verbatim
  // before the typographic pass.
  const codes: string[] = [];
  const flat = text
    .replace(/`([^`]+)`/g, (_match, body: string) => `\u0000${codes.push(body) - 1}\u0000`)
    .replace(/\[([^\]]*)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*((?:[^*]|\*(?!\*))+)\*\*/g, '$1')
    .replace(/\*((?:`[^`]*`|[^*`])+)\*/g, '$1')
    .replace(/`/g, '');
  return typographic(
    flat.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => codes[Number(index)]!),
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

/** The emphasis a marker's enclosing context (bold, italic) passes down. */
type Emphasis = { bold?: boolean; italic?: boolean };

/**
 * Inline markers, tried in this order at each position: images before links
 * (a linked badge `[![alt](src)](href)` would otherwise mis-parse as a link
 * with a literal `![alt` label — OD-11), then links (a label may hold code
 * ticks), then code, then bold before italic (so `**` never parses as two
 * italics). A bold body may hold lone asterisks — a nested `*italic*` run —
 * but never another `**`, so two separate bold runs in one line never pair
 * across the gap between them.
 */
const MARKER_PATTERNS: Array<{
  re: RegExp;
  kind: 'image' | 'linkedimage' | 'link' | 'code' | 'bold' | 'italic';
}> = [
  { re: /!\[([^\]]*)\]\(([^)]+)\)/y, kind: 'image' },
  { re: /\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)/y, kind: 'linkedimage' },
  { re: /\[([^\]]+)\]\(([^)]+)\)/y, kind: 'link' },
  { re: /`([^`]+)`/y, kind: 'code' },
  { re: /\*\*((?:[^*]|\*(?!\*))+)\*\*/y, kind: 'bold' },
  { re: /\*((?:`[^`]*`|[^*`])+)\*/y, kind: 'italic' },
];

type MarkerMatch =
  | { kind: 'image'; end: number; alt: string; src: string }
  | { kind: 'linkedimage'; end: number; alt: string; src: string; href: string }
  | { kind: 'link'; end: number; label: string; href: string }
  | { kind: 'code'; end: number; body: string }
  | { kind: 'bold'; end: number; body: string }
  | { kind: 'italic'; end: number; body: string };

/** The inline marker starting exactly at `at`, if any (sticky match). */
function matchMarkerAt(text: string, at: number): MarkerMatch | null {
  for (const { re, kind } of MARKER_PATTERNS) {
    re.lastIndex = at;
    const match = re.exec(text);
    if (match === null) continue;
    if (kind === 'image') return { kind, end: re.lastIndex, alt: match[1]!, src: match[2]! };
    if (kind === 'linkedimage')
      return { kind, end: re.lastIndex, alt: match[1]!, src: match[2]!, href: match[3]! };
    return kind === 'link'
      ? { kind, end: re.lastIndex, label: match[1]!, href: match[2]! }
      : { kind, end: re.lastIndex, body: match[1]! };
  }
  return null;
}

/**
 * Where a doc image is served from. A diagram lives in public/ and the
 * markdown points at it with a relative path, so the same line renders on
 * GitHub and on the site: a path that lands in public/ becomes its site path
 * (public/docs-diagrams/x.svg is served at /docs-diagrams/x.svg). Anything
 * else resolves like a link.
 */
export function resolveImageSrc(src: string, fileDir: string): string {
  if (/^(\/|https?:)/.test(src)) return src;
  const rel = path.relative(path.join(repoRoot, 'public'), path.resolve(fileDir, src));
  if (!rel.startsWith('..')) return `/${rel.split(path.sep).join('/')}`;
  return resolveRelativeLink(src, fileDir);
}

export function parseInlineSpans(text: string, fileDir: string): InlineSpan[] {
  return parseInline(text, fileDir, {});
}

/**
 * Left-to-right inline pass. Bold and italic bodies recurse, so code spans
 * nested inside emphasis parse into a chip instead of rendering literal
 * backticks, and a bold body containing a
 * nested `*italic*` run parses into nested spans instead of leaking its
 * markers and mis-pairing as italic; a code
 * span inside emphasis carries the emphasis's bold so a chip inside a bold
 * lead-in stays strong.
 */
function parseInline(text: string, fileDir: string, emphasis: Emphasis): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let last = 0;
  for (let i = 0; i < text.length;) {
    const marker = matchMarkerAt(text, i);
    if (marker === null) {
      i += 1;
      continue;
    }
    if (i > last) spans.push(styledText(text.slice(last, i), emphasis));
    if (marker.kind === 'image' || marker.kind === 'linkedimage') {
      const span: InlineSpan = {
        kind: 'image',
        src: resolveImageSrc(marker.src, fileDir),
        alt: inlineText(marker.alt),
      };
      if (marker.kind === 'linkedimage') span.href = resolveRelativeLink(marker.href, fileDir);
      spans.push(span);
    } else if (marker.kind === 'link') {
      spans.push({
        kind: 'link',
        href: resolveRelativeLink(marker.href, fileDir),
        text: inlineText(marker.label),
      });
    } else if (marker.kind === 'code') {
      const span: InlineSpan = { kind: 'code', text: marker.body };
      if (emphasis.bold) span.bold = true;
      spans.push(span);
    } else {
      const nested: Emphasis = { ...emphasis };
      if (marker.kind === 'bold') nested.bold = true;
      else nested.italic = true;
      spans.push(...parseInline(marker.body, fileDir, nested));
    }
    last = marker.end;
    i = marker.end;
  }
  if (last < text.length) spans.push(styledText(text.slice(last), emphasis));
  return spans;
}

function styledText(text: string, emphasis: Emphasis): InlineSpan {
  const span: InlineSpan = { kind: 'text', text: typographic(text) };
  if (emphasis.bold) span.bold = true;
  if (emphasis.italic) span.italic = true;
  return span;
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
        const cellText = (spans: InlineSpan[]) => spans.map(spanText).join('');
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
      while (i < lines.length && (/^[-*]\s/.test(lines[i]!) || /^\d+\.\s/.test(lines[i]!))) {
        // Gather the opener line and every soft-wrapped continuation into one
        // string, then run the inline pass once over the whole item: markers
        // that cross the wrap (bold, code, links) parse instead of rendering
        // literally.
        const itemLines = [lines[i]!.replace(/^[-*]\s|^\d+\.\s/, '')];
        i += 1;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!)) {
          itemLines.push(lines[i]!.trim());
          i += 1;
        }
        items.push(parseInlineSpans(itemLines.join(' '), fileDir));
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
    ? inlineText(para.spans.map(spanText).join(''))
    : '(untitled)';
}

/** A span's flat text contribution; an image contributes its alt. */
export function spanText(span: InlineSpan): string {
  return span.kind === 'image' ? span.alt : span.text;
}
