import type { Metadata } from 'next';
import { buttonClass } from '../../../design/system/components/Button';
import { DocPage } from './_components/DocPage';

export const metadata: Metadata = {
  title: 'Page not found | Pigeon',
};

/**
 * The 404 page, drawn from visit.html's site-not-found state, word for word
 * (P-9). Next.js renders it for any unknown route, with the same document
 * header and footer as the changelog, privacy and terms pages.
 */
export default function NotFoundPage() {
  return (
    <DocPage>
      <section className="cl-section cl-legal">
        <div className="cl-column">
          <p className="pg-t-eyebrow">404</p>
          <h1 className="cl-h1">This page flew off.</h1>
          <p className="cl-line">
            The link may be old, or the page moved. Try the home page or see what&apos;s new.
          </p>
          <div className="cl-notfound-links">
            <a className={buttonClass('secondary', 'md')} href="/">
              Go to the home page
            </a>
            <a className={buttonClass('secondary', 'md')} href="/changelog">
              See the changelog
            </a>
          </div>
        </div>
      </section>
    </DocPage>
  );
}
