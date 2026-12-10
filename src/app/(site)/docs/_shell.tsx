import type { ReactNode } from 'react';
import { DOCS_SIDEBAR, type SidebarSection } from './_content';
import { DocPage } from '../_components/DocPage';

/**
 * The docs shell: the document header and footer plus the docs sidebar,
 * which docs/README.md defines. Entries not on the site (CONTRIBUTING, the
 * decision records) read on GitHub; the current page is marked in the list.
 */
export function DocsShell({ page, children }: { page: { repoPath: string }; children: ReactNode }) {
  return (
    <DocPage>
      <section className="cl-section docs-section">
        <div className="docs-layout">
          <aside aria-label="Docs" className="docs-sidebar">
            {DOCS_SIDEBAR.map((section: SidebarSection) => (
              <div className="docs-nav-group" key={section.title}>
                <p className="docs-nav-heading">{section.title}</p>
                <ul className="docs-nav-list">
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
