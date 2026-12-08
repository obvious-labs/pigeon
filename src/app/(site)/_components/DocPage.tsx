import type { ReactNode } from 'react';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/**
 * The changelog, privacy, terms and 404 pages share one shell: the document
 * header (Product / Changelog / Sign in / Start free) and the single-row
 * facts footer, per visit.html's .cl-page states.
 */
export function DocPage({ current, children }: { current?: 'changelog'; children: ReactNode }) {
  return (
    <>
      <SiteHeader current={current} variant="doc" />
      <main>{children}</main>
      <SiteFooter variant="doc" />
    </>
  );
}
