import type { ReactNode } from 'react';
import { DOCS_SIDEBAR, type SidebarSection } from './_content';
import { DocPage } from '../_components/DocPage';
import { repoIsPublic } from '../links';

/**
 * The docs shell: the document header and footer plus the docs sidebar,
 * which docs/README.md defines. Entries not on the site (CONTRIBUTING, the
 * decision records) read on GitHub and render only while the repository is
 * public (NEXT_PUBLIC_REPO_IS_PUBLIC, src/env.ts); the current page is
 * marked in the list, and a section whose every entry is gated goes with
 * them rather than floating an empty heading. The docs landing page
 * (docs/README.md, which defines the sidebar and so cannot list itself) leads
 * the first section as Overview.
 */
export function DocsShell({ page, children }: { page: { repoPath: string }; children: ReactNode }) {
  const sections = repoIsPublic()
    ? DOCS_SIDEBAR
    : DOCS_SIDEBAR.map((section: SidebarSection) => ({
        ...section,
        entries: section.entries.filter((entry) => entry.onSite),
      })).filter((section) => section.entries.length > 0);

  return (
    <DocPage>
      <section className="cl-section docs-section">
        <div className="docs-layout">
          <aside aria-label="Docs" className="docs-sidebar">
            {sections.map((section: SidebarSection, index) => (
              <div className="docs-nav-group" key={section.title}>
                <p className="docs-nav-heading">{section.title}</p>
                <ul className="docs-nav-list">
                  {index === 0 && (
                    <li>
                      <a
                        aria-current={pageHref(page.repoPath) === '/docs' ? 'page' : undefined}
                        className="docs-nav-link"
                        href="/docs"
                      >
                        Overview
                      </a>
                    </li>
                  )}
                  {section.entries.map((entry) => (
                    <li key={entry.href}>
                      <a
                        aria-current={entry.onSite && entry.href === pageHref(page.repoPath) ? 'page' : undefined}
                        className={entry.onSite ? 'docs-nav-link' : 'docs-nav-link docs-nav-link--github'}
                        href={entry.href}
                      >
                        {entry.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </aside>
          <div className="docs-body">{children}</div>
        </div>
      </section>
    </DocPage>
  );
}

/** The site href a repoPath renders at (docs/README.md is the index). */
function pageHref(repoPath: string): string {
  const rest = repoPath.replace(/^docs\//, '');
  if (rest === 'README.md') return '/docs';
  return `/docs/${rest.replace(/\.md$/, '')}`;
}
