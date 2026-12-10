import { GITHUB_URL, repoIsPublic } from '../links';

/**
 * The home page's one announcement: Pigeon is an autonomous, open-source
 * product, managed by Obvious. The sentence is the site's own, word for word;
 * two of its words carry the links instead of a separate link row, so the bar
 * stays one sentence. Those two links take a dotted underline — an aside
 * rather than one of the site's standard solid-underlined links — with the
 * brand accent. After the sentence comes one call to action, "Request changes
 * on GitHub", which opens a new issue in the repository. It shares the
 * sentence's row wherever both fit and drops beneath it as a whole where
 * they do not; its label never splits. It renders only once the repository
 * is public, so no visitor is sent to a 404.
 *
 * It sits at the very top of the page, above the header, so it is the first
 * thing the page says. It is in normal document flow — not fixed, not sticky —
 * so it scrolls away with the page and never pins itself to the viewport. The
 * header is in normal flow too, so the two simply follow one another and
 * nothing has to be made room for; the open phone sheet is a fixed overlay
 * (z-index 40) that covers this bar completely while it is in view. It is
 * static markup — no database, no request-time read — so the page still loads
 * in full when the app and its services are down (P-2).
 *
 * The explainer at https://obvious.ai/autonomous-faq ships as a page
 * separately. The build owner chose to link it as given rather than wait, hide
 * or redirect it. Do not "fix" it.
 */

const NEW_ISSUE_URL = `${GITHUB_URL}/issues/new`;

export function SiteAnnouncement() {
  return (
    <aside aria-label="Announcement" className="site-announce pg-on-ink">
      <div className="site-announce-inner site-frame">
        <p className="site-announce-sentence">
          Pigeon is an{' '}
          <a className="site-announce-inline" href="https://obvious.ai/autonomous-faq">
            autonomous
          </a>
          , open-source product, managed by{' '}
          <a className="site-announce-inline" href="https://obvious.ai">
            Obvious
          </a>
          .
        </p>
        {repoIsPublic() ? (
          <a className="site-announce-cta" href={NEW_ISSUE_URL}>
            Request changes on GitHub
          </a>
        ) : null}
      </div>
    </aside>
  );
}
