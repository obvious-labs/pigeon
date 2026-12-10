import { Fragment } from 'react';

import { GITHUB_URL } from '../links';

/**
 * The home page's one announcement: Pigeon is an autonomous, open-source
 * product, managed by Obvious. It draws on the site's own sheet — the sentence
 * in the violet family the brand uses, the three destinations as the site's
 * underlined links, and the word band's slash between them.
 *
 * It sits between the header and the hero rather than above the header, so the
 * phone's menu button keeps the top of the page (P-5); the open sheet is a
 * fixed overlay, so the two never collide. It is static markup — no database,
 * no request-time read — so the page still loads in full when the app and its
 * services are down (P-2).
 *
 * Two destinations are knowingly early: https://obvious.ai/autonomous-faq
 * lands as a page separately, and the repository is still private, so it 404s
 * for the public until launch. The build owner chose to link both as given
 * rather than wait, hide or redirect them. Do not "fix" either one.
 */
const ANNOUNCEMENT_LINKS = [
  { href: 'https://obvious.ai', label: 'Obvious' },
  { href: GITHUB_URL, label: 'The source repository' },
  { href: 'https://obvious.ai/autonomous-faq', label: 'What an autonomous product is' },
] as const;

export function SiteAnnouncement() {
  return (
    <aside aria-label="Announcement" className="site-announce">
      <div className="site-announce-inner site-frame">
        <p className="site-announce-sentence">
          Pigeon is an autonomous, open-source product, managed by Obvious.
        </p>
        <span className="site-announce-links">
          {ANNOUNCEMENT_LINKS.map((link, index) => (
            <Fragment key={link.href}>
              {index > 0 ? (
                <span aria-hidden="true" className="site-announce-slash">
                  /
                </span>
              ) : null}
              <a href={link.href}>{link.label}</a>
            </Fragment>
          ))}
        </span>
      </div>
    </aside>
  );
}
