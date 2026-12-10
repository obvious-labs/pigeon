import { buttonClass } from '@design/components/Button';
import '../../site.css';
import { DocPage } from '../../_components/DocPage';

/**
 * The 404 screen for unknown docs URLs: a slug the allowlist (and therefore
 * _content.ts) does not carry. Same document design and voice as the site's
 * own 404, with the way back to the docs index.
 */
export default function NotFound() {
  return (
    <DocPage>
      <section className="cl-section cl-legal">
        <div className="cl-column">
          <p className="pg-t-eyebrow">404</p>
          <h1 className="cl-h1">This page flew off.</h1>
          <p className="cl-line">
            The page may have moved in the repository, or the link is old. The docs index has
            everything that is published.
          </p>
          <div className="cl-notfound-links">
            <a className={buttonClass('secondary', 'md')} href="/docs">
              Go to the docs
            </a>
            <a className={buttonClass('secondary', 'md')} href="/">
              Go to the home page
            </a>
          </div>
        </div>
      </section>
    </DocPage>
  );
}
