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
 * Internal notes, docs/decisions/ and bug or audit reports are internal and
 * stay off the site by not being listed (never a blocklist).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DOCS_SITE_ALLOWLIST } from '../src/app/(site)/docs/_allowlist';
import { GITHUB_URL } from '../src/app/(site)/links';
import {
  extractTitle,
  inlineText,
  parseBlocks,
  resolveRelativeLink,
  spanText,
  type InlineSpan,
} from './docs-parser';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = path.join(repoRoot, 'docs');
export const docsOutputFile = path.join(repoRoot, 'src/app/(site)/docs/_content.ts');

export type RenderedDoc = {
  slug: string[];
  /** Repository path relative to the repo root, e.g. docs/getting-started.md. */
  repoPath: string;
  title: string;
  blocks: ReturnType<typeof parseBlocks>;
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
        const summary = inlineText(after.map(spanText).join('')).replace(/^:\s*/, '').trim();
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

/**
 * Everything the generator produces, byte-for-byte: the route and the guard
 * both consume this shape, and the guard diffs it against the committed
 * _content.ts to catch staleness.
 */
export type DocsContentFile = { header: string; types: string; body: string };

/** The parsed allowlisted markdown, exactly as the generator sees it. */
export type DocsData = {
  sidebar: SidebarSectionData[];
  docs: RenderedDoc[];
  /** Allowlisted pages that rendered but no README section lists. */
  renderedButUnlisted: RenderedDoc[];
};

/** Reads the allowlisted markdown and renders it, without writing anything. */
export async function buildDocsData(): Promise<DocsData> {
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
  // when the file is gone (a removed doc, like the former build notes) the
  // entry is dropped — a GitHub blob link would be dead too. GitHub entries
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
  return { sidebar, docs, renderedButUnlisted };
}

/** Serializes the rendered docs to the exact bytes _content.ts carries. */
export function renderContentFile({ sidebar, docs }: DocsData): DocsContentFile {
  const header = `/**
 * Generated by scripts/docs-build.ts from the allowlisted docs/** files.
 * Do not edit by hand: edit docs/*.md (or the allowlist in _allowlist.ts)
 * and run pnpm docs:build. No markdown dependency sits in the request
 * path: this module is the only thing the docs route reads.
 */

`;

  const types = `export type InlineSpan =
  | { kind: 'text'; text: string; bold?: boolean; italic?: boolean }
  | { kind: 'code'; text: string; bold?: boolean }
  | { kind: 'link'; href: string; text: string }
  | { kind: 'image'; src: string; alt: string; href?: string };

export type DocsBlock =
  | { kind: 'heading'; level: number; text: string; id: string }
  | { kind: 'paragraph'; spans: InlineSpan[] }
  | { kind: 'list'; ordered: boolean; items: InlineSpan[][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'table'; head: InlineSpan[][]; rows: InlineSpan[][][] }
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

  return { header, types, body };
}

async function main() {
  const data = await buildDocsData();
  const { header, types, body } = renderContentFile(data);
  await mkdir(path.dirname(docsOutputFile), { recursive: true });
  await writeFile(docsOutputFile, header + types + body);
  const unlisted = data.renderedButUnlisted.map((d) => d.repoPath).join(', ') || 'none';
  process.stdout.write(
    `Wrote ${path.relative(repoRoot, docsOutputFile)}: ${data.docs.length} pages, ${data.sidebar.length} sidebar sections, rendered but not in README: ${unlisted}\n`,
  );
}

/**
 * Only the CLI entry writes: `pnpm docs:build`. Importing this module (the
 * docs guard and its test) renders without side effects, so a test run never
 * touches the committed _content.ts.
 */
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
