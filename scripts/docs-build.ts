/**
 * Renders the public docs pages at build time. Run by hand and by CI (the
 * `docs:check` script) whenever a docs/** markdown file changes: it reads the
 * allowlisted files, follows the sidebar structure in docs/README.md, and
 * writes src/app/(site)/docs/_content.ts, which the docs route imports. The
 * committed _content.ts is the only thing next build reads; no markdown
 * dependency is in the request path.
 *
 * Allowlist (this generator and the route both read it, via _allowlist.ts):
 * only the top-level files and folders listed there render on the site.
 * BUILD-NOTES.md, docs/decisions/ and bug or audit reports are internal and
 * stay off the site by not being listed (never a blocklist).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DOCS_SITE_ALLOWLIST } from '../src/app/(site)/docs/_allowlist';
import { GITHUB_URL } from '../src/app/(site)/links';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = path.join(repoRoot, 'docs');
const outputFile = path.join(repoRoot, 'src/app/(site)/docs/_content.ts');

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
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'hr' };

export type RenderedDoc = {
  slug: string[];
  /** Repository path relative to the repo root, e.g. docs/getting-started.md. */
  repoPath: string;
  title: string;
  blocks: ParsedBlock[];
};

export type SidebarSectionData = {
  title: string;
  entries: {
    title: string;
    slug: string[];
    /** Site path when onSite, else the file's URL on GitHub. */
    href: string;
    onSite: boolean;
    summary: string;
  }[];
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/** Inline markdown to plain text (code spans, links, emphasis flattened). */
function inlineText(text: string): string {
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
function resolveRelativeLink(href: string, fileDir: string): string {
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

function parseInlineSpans(text: string, fileDir: string): InlineSpan[] {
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

function parseBlocks(markdown: string, fileDir: string): ParsedBlock[] {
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
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith('|')) {
        const cells = lines[i]!.split('|')
          .slice(1, -1)
          .map((c) => inlineText(c.trim()));
        if (!cells.every((c) => /^-{3,}$/.test(c) || c === '')) rows.push(cells);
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
          // Soft-wrapped continuation: append as text, keeping the spans
          // (and their links) already parsed for this item.
          items[items.length - 1]!.push({
            kind: 'text',
            text: typographic(` ${lines[i]!.trim()}`),
          });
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
function extractTitle(blocks: ParsedBlock[]): string {
  const h1 = blocks.find((b) => b.kind === 'heading' && b.level === 1);
  if (h1 && h1.kind === 'heading') return h1.text;
  const para = blocks.find((b) => b.kind === 'paragraph');
  return para && para.kind === 'paragraph'
    ? inlineText(para.spans.map((s) => s.text).join(''))
    : '(untitled)';
}

/**
 * The sidebar comes from docs/README.md alone: every h2 is a section, every
 * list entry whose first span is a link is an item in README order, with the
 * text after the link as its summary. Entries resolve to a /docs page when
 * the target is an allowlisted markdown file, and to the file on GitHub
 * otherwise (CONTRIBUTING, decisions, the design system), so no sidebar
 * entry ever links to a site 404.
 */
function parseReadmeSidebar(readme: string): SidebarSectionData[] {
  const blocks = parseBlocks(readme, docsDir);
  const sections: SidebarSectionData[] = [];
  let current: SidebarSectionData | undefined;

  for (const block of blocks) {
    if (block.kind === 'heading' && block.level === 2) {
      current = { title: block.text, entries: [] };
      sections.push(current);
      continue;
    }
    if (block.kind === 'list' && current) {
      for (const spans of block.items) {
        const link = spans.find(
          (s): s is Extract<InlineSpan, { kind: 'link' }> => s.kind === 'link',
        );
        if (!link) continue;
        const after = spans.slice(spans.indexOf(link) + 1);
        const summary = inlineText(after.map((s) => s.text).join(''))
          .replace(/^:\s*/, '')
          .trim();
        if (link.href === '/docs' || link.href.startsWith('/docs/')) {
          // parseInlineSpans already resolved this link to a site page.
          const slug = link.href === '/docs' ? [] : link.href.replace(/^\/docs\//, '').split('/');
          current.entries.push({ title: link.text, slug, href: link.href, onSite: true, summary });
          continue;
        }
        if (/^https?:/.test(link.href)) {
          current.entries.push({
            title: link.text,
            slug: [],
            href: link.href,
            onSite: false,
            summary,
          });
          continue;
        }
        if (/^(\/|#|mailto:)/.test(link.href)) continue; // anchors and mailtos stay out
        const resolved = path.resolve(docsDir, link.href);
        const rel = path.relative(docsDir, resolved);
        if (rel.startsWith('..')) {
          // Outside docs/: GitHub only.
          const repoRel = path.relative(repoRoot, resolved);
          current.entries.push({
            title: link.text,
            slug: [],
            href: `${GITHUB_URL}/blob/main/${repoRel}`,
            onSite: false,
            summary,
          });
          continue;
        }
        if (!rel.endsWith('.md')) {
          // A directory inside docs/ (e.g. decisions/): no single page.
          current.entries.push({
            title: link.text,
            slug: [],
            href: `${GITHUB_URL}/tree/main/docs/${rel}`,
            onSite: false,
            summary,
          });
          continue;
        }
        const slug = rel === 'README.md' ? [] : rel.replace(/\.md$/, '').split('/');
        current.entries.push({
          title: link.text,
          slug,
          href: resolveRelativeLink(link.href, docsDir),
          onSite: true,
          summary,
        });
      }
    }
  }
  return sections;
}

/** Docs/ paths from the allowlist: README.md first, then the rest in list order. */
function allowlistToPaths(): { entry: string; slug: string[] }[] {
  const sorted = [...DOCS_SITE_ALLOWLIST].sort((a, b) => {
    const aReadme = a === 'README.md';
    const bReadme = b === 'README.md';
    if (aReadme !== bReadme) return aReadme ? -1 : 1;
    return 0;
  });
  return sorted.map((entry) => ({
    entry,
    slug: entry === 'README.md' ? [] : entry.replace(/\.md$/, '').split('/'),
  }));
}

/**
 * A rendered page's list items may link a /docs path that is not a rendered
 * page (the README's reference list does). Such an item is repointed at the
 * file on GitHub when the file exists, and dropped when it does not — a
 * dead link either way otherwise. Mid-prose links stay as parsed; the
 * generator only touches items that lead with the link.
 */
function repointUnrenderedLinks(docs: RenderedDoc[]): void {
  const rendered = new Set(docs.map((d) => d.slug.join('/')));
  for (const doc of docs) {
    for (const block of doc.blocks) {
      if (block.kind !== 'list') continue;
      block.items = block.items.filter((spans) => {
        const link = spans[0];
        if (link === undefined || link.kind !== 'link' || !link.href.startsWith('/docs/')) {
          return true;
        }
        const slugPath = link.href.replace(/^\/docs\//, '');
        if (slugPath === '' || rendered.has(slugPath)) return true;
        return existsSync(path.join(docsDir, `${slugPath}.md`));
      });
      for (const spans of block.items) {
        const link = spans[0];
        if (link === undefined || link.kind !== 'link' || !link.href.startsWith('/docs/')) continue;
        const slugPath = link.href.replace(/^\/docs\//, '');
        if (slugPath !== '' && !rendered.has(slugPath)) {
          link.href = `${GITHUB_URL}/blob/main/docs/${slugPath}.md`;
        }
      }
    }
  }
}

async function main() {
  const readme = await readFile(path.join(docsDir, 'README.md'), 'utf8');
  const sidebar = parseReadmeSidebar(readme);
  const onSiteSlugs = new Set(sidebar.flatMap((s) => s.entries.map((e) => e.slug.join('/'))));

  const docs: RenderedDoc[] = [];
  for (const { entry, slug } of allowlistToPaths()) {
    let raw: string;
    try {
      raw = await readFile(path.join(docsDir, entry), 'utf8');
    } catch {
      continue; // allowlisted but missing from disk: skipped, the route reports it
    }
    docs.push({
      slug,
      repoPath: `docs/${entry}`,
      title: '',
      blocks: parseBlocks(raw, path.join(docsDir, path.dirname(entry))),
    });
  }
  for (const doc of docs) {
    doc.title = extractTitle(doc.blocks);
  }

  // A README entry whose target is not a rendered page must not link a
  // site 404. When the file exists on disk (unallowlisted, like
  // product/acceptance-criteria.md) the entry reads on GitHub instead;
  // when the file is gone (BUILD-NOTES.md was removed in #246) the entry
  // is dropped — a GitHub blob link would be dead too. GitHub entries
  // (no slug) keep their classification.
  for (const section of sidebar) {
    section.entries = section.entries.filter((entry) => {
      if (entry.slug.length === 0) return true;
      if (docs.some((d) => d.slug.join('/') === entry.slug.join('/'))) return true;
      return existsSync(path.join(docsDir, `${entry.slug.join('/')}.md`));
    });
    for (const entry of section.entries) {
      if (entry.slug.length > 0 && !docs.some((d) => d.slug.join('/') === entry.slug.join('/'))) {
        entry.onSite = false;
        entry.href = `${GITHUB_URL}/blob/main/docs/${entry.slug.join('/')}.md`;
      }
    }
  }
  repointUnrenderedLinks(docs);
  const renderedButUnlisted = docs.filter(
    (d) => d.slug.length > 0 && !onSiteSlugs.has(d.slug.join('/')),
  );

  const header = `/**
 * Generated by scripts/docs-build.ts from the allowlisted docs/** files.
 * Do not edit by hand: edit docs/*.md (or the allowlist in _allowlist.ts)
 * and run pnpm docs:build. No markdown dependency sits in the request
 * path: this module is the only thing the docs route reads.
 */

`;

  const types = `export type InlineSpan =
  | { kind: 'text'; text: string; bold?: boolean; italic?: boolean }
  | { kind: 'code'; text: string }
  | { kind: 'link'; href: string; text: string };

export type DocsBlock =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'paragraph'; spans: InlineSpan[] }
  | { kind: 'list'; ordered: boolean; items: InlineSpan[][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'hr' };

export type DocsPage = {
  slug: string[];
  repoPath: string;
  title: string;
  blocks: DocsBlock[];
};

/** The per-entry shape inside SidebarSection (@public: read by the docs
 * shell's tests even when the value import is the only runtime use). */
export type SidebarEntry = {
  title: string;
  slug: string[];
  href: string;
  onSite: boolean;
  summary: string;
};

export type SidebarSection = {
  title: string;
  entries: SidebarEntry[];
};

`;

  const body = `export const DOCS_SIDEBAR: SidebarSection[] = ${JSON.stringify(sidebar, null, 2)};

export const DOCS_PAGES: DocsPage[] = ${JSON.stringify(docs, null, 2)};
`;

  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, header + types + body);
  const unlisted = renderedButUnlisted.map((d) => d.repoPath).join(', ') || 'none';
  process.stdout.write(
    `Wrote ${path.relative(repoRoot, outputFile)}: ${docs.length} pages, ${sidebar.length} sidebar sections, rendered but not in README: ${unlisted}\n`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
