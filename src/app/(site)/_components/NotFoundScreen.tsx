import { buttonClass } from '../../../../design/system/components/Button';
import '../site.css';
import { DocPage } from './DocPage';

/**
 * The 404 screen, drawn from visit.html's site-not-found state, word for
 * word (P-9). Shared by the root not-found route (the one Next renders for
 * unknown paths) and the route group, so both draw the document design with
 * its stylesheet.
 */
export function NotFoundScreen() {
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
