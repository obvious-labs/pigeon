import type { ReactNode } from 'react';
import './page-banner.css';

export type PageBannerTone = 'failure';

export interface PageBannerProps {
  /** What happened, e.g. "Card added". */
  title: string;
  /** The rest of the line, e.g. the card and payment facts. */
  line: string;
  /** At most one action, from the Button component. */
  action?: ReactNode;
  /** failure draws the failure tint and announces as an alert. */
  tone?: PageBannerTone;
}

/**
 * The banner row at the top of a page's content.
 * Cut from design/prototypes/billing.html (#billing-card-added).
 * Draws the same .pg-banner root as the Banner component by design: the
 * pattern is that banner sized for a page top.
 */
export function PageBanner({ title, line, action, tone }: PageBannerProps) {
  return (
    <div
      className={tone === 'failure' ? 'pg-banner pg-banner--failure' : 'pg-banner'}
      role={tone === 'failure' ? 'alert' : 'status'}
    >
      <div>
        <b>{title}</b>
        <span className="pg-banner-line">{line}</span>
      </div>
      {action}
    </div>
  );
}
