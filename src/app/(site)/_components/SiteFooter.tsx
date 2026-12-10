/**
 * The website footer, drawn from visit.html: the home page's dark call-and-
 * facts footer, and the changelog/legal pages' single-row facts footer.
 * Signed in, the home footer's one action becomes "Open Pigeon" (P-3).
 *
 * The on-ink action uses the prototype's pg-btn--light class: the library's
 * Button has no light tone on main (primary/secondary/quiet), and design
 * system internals are out of scope.
 */
import { AGPL_URL, DOCS_URL, GITHUB_URL, repoIsPublic } from '../links';
import { FooterStatus } from './FooterStatus';

type SiteFooterVariant = 'home' | 'doc';

export interface SiteFooterProps {
  variant: SiteFooterVariant;
  signedIn?: boolean;
}

export function SiteFooter({ variant, signedIn = false }: SiteFooterProps) {
  if (variant === 'doc') {
    return (
      <footer className="cl-footer">
        <div className="cl-footer-row">
          <FooterStatus variant="doc" />
          <span className="cl-footer-fact">trypigeon.app</span>
          <span className="cl-footer-fact cl-footer-links">
            {repoIsPublic() && <a href={GITHUB_URL}>GitHub</a>}
            <a href={DOCS_URL}>Docs</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
          </span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer pg-on-ink">
      <div className="site-frame site-footer-inner">
        <div className="site-footer-call">
          <div className="site-footer-words">
            <h2 className="site-h2">Clear the rooftop.</h2>
            <p className="site-sub site-sub--on-ink site-sub--wide">
              Point your support@ address at Pigeon and watch the first hundred messages sort
              themselves.
            </p>
          </div>
          {signedIn === true ? (
            <a className="pg-btn pg-btn--light pg-btn--xl" href="/inbox/all">
              Open Pigeon
            </a>
          ) : (
            <a className="pg-btn pg-btn--light pg-btn--xl" href="/sign-in?intent=start">
              Start free
            </a>
          )}
        </div>
        <div className="site-footer-facts">
          <FooterStatus variant="home" />
          <span className="site-footer-fact">trypigeon.app</span>
          <span className="site-footer-fact site-footer-links">
            {repoIsPublic() && <a href={GITHUB_URL}>GitHub</a>}
            <a href={DOCS_URL}>Docs</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href={AGPL_URL}>AGPL-3.0</a>
          </span>
          <span className="site-footer-fact">
            Licensed AGPL-3.0. Contributions are inbound = outbound.
          </span>
        </div>
        <div aria-hidden="true" className="site-wordmark-giant">
          pigeon
        </div>
      </div>
    </footer>
  );
}
