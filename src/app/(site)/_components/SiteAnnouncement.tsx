import { GITHUB_URL } from '../links';

/**
 * The home page's one announcement: Pigeon is an autonomous, open-source
 * product, managed by Obvious. The sentence is the site's own, word for word;
 * two of its words carry the links instead of a separate link row, so the bar
 * stays one sentence. Those two links take a dotted underline — an aside
 * rather than one of the site's standard solid-underlined links — with the
 * brand accent on the ink surface. The call to action shares the sentence's row
 * wherever one row fits, and drops beneath it as one unbroken line when it does
 * not, so the bar reads as a single line at width and as the accepted stack on a
 * phone.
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
 * All three destinations are knowingly early: the explainer at
 * https://obvious.ai/autonomous-faq ships as a page separately, and the
 * repository is still private, so it and its new-issue route both 404 for the
 * public until launch. The build owner chose to link all three as given rather
 * than wait, hide or redirect them. Do not "fix" any of them.
 */

/** The repository's new-issue form, built from the shared repository URL. */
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
        <a className="site-announce-cta" href={NEW_ISSUE_URL}>
          Request features on Github
        </a>
      </div>
    </aside>
  );
}
