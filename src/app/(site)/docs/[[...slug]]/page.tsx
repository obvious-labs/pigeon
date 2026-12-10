import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DOCS_PAGES } from '../_content';
import { DocsView } from '../_view';
import { DocsShell } from '../_shell';

export const dynamicParams = false;

export const metadata: Metadata = {
  title: 'Pigeon documentation',
};

/** Slugs are known at build time: the docs are fully static (P-2). */
export function generateStaticParams() {
  return DOCS_PAGES.map((page) => ({ slug: page.slug }));
}

/**
 * The docs route. Every page's content was rendered from docs/*.md at
 * generation time (scripts/docs-build.ts), so serving a page reads typed
 * data and no markdown dependency sits in the request path. Unknown slugs
 * and pages the allowlist keeps off the site land in notFound: the route
 * can only render what _content.ts carries.
 */
export default async function DocsPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const key = slug.join('/');
  const page = DOCS_PAGES.find((candidate) => candidate.slug.join('/') === key);
  if (!page) {
    notFound();
  }
  return (
    <DocsShell page={page}>
      <DocsView page={page} />
    </DocsShell>
  );
}
