import { buttonClass } from '@design/components/Button';
import '../site.css';
import { DocPage } from './DocPage';

/**
 * The 404 screen's content, drawn from visit.html's site-not-found state,
 * word for word (P-9). One screen for both sessions (S-4): signed out,
 * NotFoundScreen draws it on the site's document frame; signed in, the root
 * not-found draws the same content inside the app shell's PageShell, so the
 * 404's words and spacing are the same on both sides of the session.
 */
export function NotFoundContent() {
  return (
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
  );
}

/** The signed-out 404: the content on the site's document frame (P-9). */
export function NotFoundScreen() {
  return (
    <DocPage>
      <NotFoundContent />
    </DocPage>
  );
}
